"""Onboarding agent — builds a room's semantic layer.

Tool-calling-first in the real design (introspect → profile → detect joins → read
docs → propose KPIs). This build drives that through the deterministic builder and
returns the ~20% ambiguities for the human to confirm; confirmations are persisted
into the layer and never re-asked. LLM enrichment plugs in via `llm` when a key is set.
"""
from __future__ import annotations

from app.domain.rooms.models import Room
from app.domain.semantic import builder
from app.domain.semantic.models import SemanticLayer


def build_semantic_layer(room: Room) -> SemanticLayer:
    """Introspect the room's selected tables and draft its semantic layer."""
    return builder.build(room.sources, room.selected_tables)


def resolve(layer: SemanticLayer, ambiguity_id: str, answer: str) -> SemanticLayer:
    """Persist a human confirmation — the accuracy moat. Never re-asked once set."""
    for a in layer.ambiguities:
        if a.id == ambiguity_id:
            a.answer = answer
    return layer
