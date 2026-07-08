# DataCove — Concept

## One sentence
Connect your data, get a chatbot that actually knows it — isolated per **data room.**

## The primitive: data room
A data room is the unit of **isolation + permission + context scope**. It owns:
its connected sources, its generated semantic layer, its access list, its chat history.
**A query never crosses room boundaries.**

- Enterprise: a room = a department, project, or deal room.
- SMB / agency: a room = one client, or one topic.

## Two engines under one roof
| | Structured (DBs, sheets) | Unstructured (docs, apps) |
|---|---|---|
| Query path | **text-to-SQL** over a semantic layer | **vector RAG** over embeddings |
| "Knowing the data" means | schema, joins, KPIs, glossary | chunking, embedding, reranking |
| Accuracy risk | high (wrong join → wrong number, silently) | medium (retrieval miss) |

A **router** decides per question: numbers → SQL, knowledge → docs, sometimes both.

## The wedge: structured-data accuracy
We compete on **"the numbers are right"** — trustworthy text-to-SQL on real business
databases. Most competitors are doc-RAG tools that fall apart on messy enterprise schemas.

## Why the semantic layer is agent-built, not fully automatic
Some knowledge is **provably not in the data**: what `STATUS=3` means, how "on-time
payment" is defined, which of two join paths is canonical. So:

1. **Agent auto-drafts ~80% via tool-calling** — `introspect_schema`, `profile_column`,
   `detect_relationships`, `cluster_similar_columns`, `read_docs`, `propose_kpis`.
2. **Human confirms the unknowable ~20%** — "STATUS ∈ {1,2,3}; guessing 3 = overdue —
   right?" — and the answer is **remembered**, never asked twice.

That confirm-and-remember loop is the **accuracy moat**: an accumulated, corrected
semantic layer per room that competitors can't copy.

## Audience & sequencing
SMB + Enterprise, but sequence it: **structured sources first** (where accuracy is provable),
then documents, then SaaS apps. The data-room primitive serves both audiences from day one;
trust features (SSO, VPC, RLS, audit) come in for enterprise.

## Landscape
Crowded — Glean, Onyx, Vectara, Snowflake Cortex Analyst, every BI vendor's "ask AI."
Differentiation = structured-data accuracy + data-room isolation, not generic chat.
