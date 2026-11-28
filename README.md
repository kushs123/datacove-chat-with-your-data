# 🌊 DataCove

**Connect your data. Get a chatbot that actually knows it. Isolated per data room.**

DataCove is a multi-tenant "chat with your data" platform. Users connect their own
data sources into isolated **data rooms**; an onboarding agent auto-builds a semantic
layer for each room, and a query agent answers questions accurately — leading with
**trustworthy text-to-SQL over structured business data.**

> Born from a production finance chatbot: there, the semantic layer was written by hand.
> Here an agent builds it, and one database becomes any source, isolated into rooms.

## The problem

Generic "chat with your data" tools guess at joins and metric definitions, so business
users get confident wrong numbers. Accuracy comes from a semantic layer (which tables
join how, what "revenue" means), and that layer normally takes weeks to hand-build.
DataCove drafts it automatically, lets users correct it, and remembers the corrections.

## Architecture

```mermaid
flowchart LR
  U[User] --> W[Next.js web app]
  W --> A[FastAPI]
  A --> R{Data room}
  R --> C[Connectors<br/>DB, CSV/Excel]
  R --> S[Semantic layer]
  O[Onboarding agent] -->|drafts| S
  Q[Query agent] -->|reads| S
  Q -->|text-to-SQL| C
```

---

## Monorepo layout

```
datacove/
├── web/          # Next.js 15 + React 19 + Tailwind v4 + shadcn/ui  (frontend)
├── api/          # FastAPI + Anthropic SDK                          (backend)
├── docs/         # CONCEPT.md, ARCHITECTURE.md
├── .claude/      # Claude Code settings for this repo
├── docker-compose.yml
└── Makefile      # one-liners: make dev / make web / make api
```

## Core concepts

| Concept          | Meaning                                                              |
|------------------|---------------------------------------------------------------------|
| **Data room**    | Isolated space owning its sources, semantic layer, access list, chat |
| **Connector**    | Adapter to a data source (DB / documents / SaaS app)                 |
| **Semantic layer** | Per-room knowledge: schema, joins, KPIs, glossary — agent-built    |
| **Onboarding agent** | Tool-calls its way to ~80% of the semantic layer, confirms the rest |
| **Query agent**  | Routes a question (SQL vs docs) and answers within one room          |

## Quick start

```bash
# frontend  (http://localhost:3000)
cd web && npm install && npm run dev

# backend   (http://localhost:8080, docs at /docs)
cd api && python3 -m venv .venv && source .venv/bin/activate
pip install -e '.[dev]' && uvicorn app.main:app --reload --port 8080
```

Or from the repo root: `make dev`.

See [`docs/CONCEPT.md`](docs/CONCEPT.md) for the product thinking and
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the system design.

## Licence

Source available for viewing only — all rights reserved. See [LICENSE](LICENSE). For a demo or licensing enquiry, get in touch via GitHub.
