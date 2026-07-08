# DataCove — Architecture (draft)

> Scaffolding-stage sketch. Folders exist; logic does not yet.

## High-level

```
┌──────────────┐        ┌───────────────────────────────────────────────┐
│   web (Next)  │  HTTP  │                  api (FastAPI)                 │
│  rooms · chat │◀──────▶│  api/routes ──▶ domain/                        │
└──────────────┘        │                 ├── rooms/       (isolation)   │
                        │                 ├── connectors/  (data sources)│
                        │                 ├── semantic/    (knowledge)   │
                        │                 └── agents/       (LLM)         │
                        └───────────────────────────────────────────────┘
                                     │                      │
                              data sources           Anthropic API
                         (Snowflake, Postgres,
                          docs, SaaS apps …)
```

## Request flows

**Onboarding (connect a source → live chatbot):**
```
connect source → connector introspects → onboarding agent profiles (tools)
  → drafts semantic layer → user confirms ambiguous bits → layer saved to room
```

**Query (ask a question):**
```
question + room_id → query agent routes (SQL vs docs)
  → SQL: build query from semantic layer → execute → answer
  → docs: retrieve chunks → answer
  → (blend when needed) → cite sources
```

## Boundaries & rules
- **Room isolation** is enforced at the `domain/rooms` boundary; every connector call,
  retrieval, and query carries a `room_id`.
- **Connectors** implement one interface (`introspect`, `sample`, `execute`). Adding a
  source type = adding a connector, no changes elsewhere.
- **Agents** are the only place Anthropic is called.

## Open decisions (tracked, not yet made)
- Persistence: Postgres for metadata + rooms; vector store (Qdrant/pgvector) for docs.
- Auth / multi-tenancy model (org → rooms → members).
- Where the semantic layer lives (DB rows vs. generated knowledge files vs. both).
- Streaming transport for chat (SSE from FastAPI ↔ frontend).
