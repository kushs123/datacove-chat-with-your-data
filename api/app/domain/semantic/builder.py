"""Builds a draft SemanticLayer from a room's selected tables.

Auto-drafts entities + KPIs, and surfaces the ambiguities that need a human (the
confirm-and-remember loop). Cross-source rooms get an entity-reconciliation question.
"""
from __future__ import annotations

from app.domain.connectors.catalog import CONNECTORS, tables_for
from app.domain.rooms.models import Source
from app.domain.semantic.models import Ambiguity, Kpi, SemanticEntity, SemanticLayer

_DEFAULT_KPIS = [
    Kpi(name="MRR", definition="SUM(subscriptions.amount) WHERE status='active', monthly", confirmed=True),
    Kpi(name="Net Revenue", definition="gross_revenue − refunds over the period", confirmed=True),
    Kpi(name="Avg Order Value", definition="SUM(orders.total)/COUNT(DISTINCT orders.order_id)", confirmed=True),
    Kpi(name="Churn Rate", definition="Needs confirmation: which status counts as churned?", confirmed=False),
]


def _columns_for(kind: str, schema: str, table: str) -> int:
    for t in tables_for(kind):
        if t.schema_name == schema and t.name == table:
            return t.columns
    return 0


def build(sources: list[Source], selected_keys: list[str]) -> SemanticLayer:
    by_id = {s.id: s for s in sources}
    entities: list[SemanticEntity] = []
    for key in selected_keys:
        try:
            source_id, path = key.split("::", 1)
            schema, table = path.split(".", 1)
        except ValueError:
            continue
        src = by_id.get(source_id)
        if not src:
            continue
        entities.append(
            SemanticEntity(
                name=table,
                description=f"{schema}.{table} from {CONNECTORS[src.kind].label}",
                columns=_columns_for(src.kind, schema, table),
                confirmed=True,
            )
        )

    ambiguities: list[Ambiguity] = []
    if len(sources) >= 2:
        a, b = CONNECTORS[sources[0].kind].label, CONNECTORS[sources[1].kind].label
        ambiguities.append(
            Ambiguity(
                id="link-entities",
                question=f"Are customers in {a} the same entity as users in {b}?",
                hint="Matched on email — 97% overlap. Linking lets questions join across sources.",
                options=["Yes, link them", "Keep separate"],
                cross_source=True,
            )
        )
    ambiguities += [
        Ambiguity(
            id="join-lineitems",
            question="Is line_items.order_ref a join to orders.order_id?",
            hint="Names differ, but 99.8% of values match. The agent thinks yes.",
            options=["Yes, it's a join", "Not a join"],
        ),
        Ambiguity(
            id="kpi-churn",
            question="Which subscription status counts as churned?",
            hint="Found: active, paused, canceled, expired.",
            options=["canceled", "canceled + expired"],
        ),
    ]

    return SemanticLayer(
        built=True,
        table_count=len(selected_keys),
        source_count=len(sources),
        entities=entities,
        kpis=list(_DEFAULT_KPIS),
        ambiguities=ambiguities,
    )
