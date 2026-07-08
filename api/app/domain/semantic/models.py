"""Semantic-layer data structures — a room's accumulated knowledge about its data."""
from __future__ import annotations

from pydantic import BaseModel


class SemanticEntity(BaseModel):
    name: str
    description: str
    columns: int
    confirmed: bool = False


class Kpi(BaseModel):
    name: str
    definition: str
    confirmed: bool = False


class Ambiguity(BaseModel):
    """Something the agent couldn't derive on its own — the confirm-and-remember loop."""

    id: str
    question: str
    hint: str
    options: list[str]
    cross_source: bool = False
    answer: str | None = None  # set once the human resolves it


class SemanticLayer(BaseModel):
    built: bool = False
    table_count: int = 0
    source_count: int = 0
    entities: list[SemanticEntity] = []
    kpis: list[Kpi] = []
    ambiguities: list[Ambiguity] = []

    @property
    def unresolved(self) -> int:
        return sum(1 for a in self.ambiguities if a.answer is None)
