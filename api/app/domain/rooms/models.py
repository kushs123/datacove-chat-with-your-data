"""Data-room models. A room is the isolation boundary — it belongs to one account and
owns its sources, selected tables, semantic layer, prompts, governance, and versions."""
from __future__ import annotations

from datetime import datetime, timezone

from pydantic import BaseModel, Field

from app.domain.semantic.models import SemanticLayer


class Source(BaseModel):
    id: str
    kind: str
    host: str
    table_count: int
    status: str = "connected"


class RoomConfig(BaseModel):
    name: str
    description: str = ""
    system_prompt: str = ""
    user_prompt: str = ""


class RoomVersion(BaseModel):
    version: int
    saved_at: str
    author: str
    note: str
    status: str  # draft | published
    config: RoomConfig


class Governance(BaseModel):
    # answer_mode maps to the security "privacy dial": prose = summarize results with
    # the model; aggregates = only aggregated/masked rows; data_only = never send to model.
    answer_mode: str = "prose"
    pii_masking: bool = False


class Member(BaseModel):
    email: str
    role: str  # admin | member | viewer


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


class Room(BaseModel):
    id: str
    account_id: str
    name: str
    description: str = ""
    system_prompt: str = ""
    user_prompt: str = ""
    sources: list[Source] = []
    selected_tables: list[str] = []  # keys: "{source_id}::{schema}.{table}"
    semantic: SemanticLayer = Field(default_factory=SemanticLayer)
    versions: list[RoomVersion] = []
    governance: Governance = Field(default_factory=Governance)
    members: list[Member] = []
    created_at: str = Field(default_factory=_now)

    # ── derived ──
    @property
    def status(self) -> str:
        if not self.semantic.built:
            return "onboarding"
        return "needs input" if self.semantic.unresolved else "ready"

    def config(self) -> RoomConfig:
        return RoomConfig(
            name=self.name, description=self.description,
            system_prompt=self.system_prompt, user_prompt=self.user_prompt,
        )

    def next_version(self) -> int:
        return (max((v.version for v in self.versions), default=-1)) + 1

    def save_version(self, note: str, author: str, status: str = "published") -> RoomVersion:
        v = RoomVersion(
            version=self.next_version(), saved_at=_now(), author=author,
            note=note or "Updated room configuration", status=status, config=self.config(),
        )
        self.versions.append(v)
        return v
