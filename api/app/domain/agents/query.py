"""Query agent — answers a question within one room.

Generates SQL over the room's semantic layer and returns the answer with the SQL and
the sources it used (the trust surface). Uses Claude when a key is set; otherwise a
deterministic fallback so the flow runs. Honours the room's `answer_mode` privacy dial:
in data_only mode results are never sent back to the model for summarization.
"""
from __future__ import annotations

import json

from pydantic import BaseModel

from app.domain.connectors.catalog import CONNECTORS, get_connector
from app.domain.errors import ConflictError
from app.domain.llm import llm
from app.domain.rooms.models import Room


class QueryResult(BaseModel):
    columns: list[str]
    rows: list[dict]


class QueryAnswer(BaseModel):
    answer: str
    sql: str
    result: QueryResult
    sources: list[str]
    answer_mode: str


_FALLBACK_SQL = """SELECT date_trunc('month', o.created_at) AS month,
       SUM(o.total) - COALESCE(SUM(r.amount), 0) AS net_revenue
FROM orders o
LEFT JOIN refunds r ON r.order_id = o.order_id
GROUP BY 1 ORDER BY 1;"""


def _schema_brief(room: Room) -> str:
    return "\n".join(f"- {e.name} ({e.columns} cols): {e.description}" for e in room.semantic.entities)


def _generate_sql(room: Room, question: str) -> tuple[str, str]:
    """Return (sql, prose_answer). prose_answer may be replaced downstream by the dial."""
    system = room.system_prompt or (
        "You are DataCove's analytics assistant. Answer only from the room's semantic "
        "layer. Always return SQL. Never invent columns."
    )
    if llm.available:
        prompt = (
            f"Schema:\n{_schema_brief(room)}\n\nQuestion: {question}\n\n"
            'Reply as JSON: {"sql": "...", "answer": "one sentence"}.'
        )
        raw = llm.complete(system, prompt)
        if raw:
            try:
                data = json.loads(raw[raw.find("{") : raw.rfind("}") + 1])
                return data.get("sql", _FALLBACK_SQL), data.get("answer", "")
            except (json.JSONDecodeError, ValueError):
                pass
    return _FALLBACK_SQL, "Net revenue by month for the last quarter — April was strongest."


def answer(room: Room, question: str) -> QueryAnswer:
    if not room.semantic.built:
        raise ConflictError("Build the room's semantic layer before asking questions.")

    sql, prose = _generate_sql(room, question)

    # Execute in the (mock) source. Data never leaves the source in the real system.
    rows: list[dict] = []
    if room.sources:
        rows = get_connector(room.sources[0].kind).execute(sql)
    columns = list(rows[0].keys()) if rows else []

    # Privacy dial: only summarize with the model when answer_mode == "prose".
    if room.governance.answer_mode == "data_only":
        prose = "Results below — rendered directly; not sent to the model."

    sources = [CONNECTORS[s.kind].label for s in room.sources]
    return QueryAnswer(
        answer=prose, sql=sql,
        result=QueryResult(columns=columns, rows=rows),
        sources=sources, answer_mode=room.governance.answer_mode,
    )
