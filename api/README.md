# DataCove — api

FastAPI · Python 3.12+ · Anthropic SDK.

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -e '.[dev]'
cp .env.example .env
uvicorn app.main:app --reload --port 8080   # http://localhost:8080  (docs at /docs)
pytest
```

## Layout (`app/`)
- `main.py` — app + router wiring.  `config.py` — settings from env.
- `api/routes/` — thin HTTP handlers (`health`, `rooms`, `chat`).
- `domain/rooms/` — the data-room aggregate (isolation boundary).
- `domain/connectors/` — one interface per data source (`base.py`).
- `domain/semantic/` — the per-room semantic layer + builder.
- `domain/agents/` — `onboarding` (builds the layer via tools) and `query` (answers).

**Rule:** every read/query carries a `room_id`; nothing crosses room boundaries.
LLM calls live only in `domain/agents/`.
