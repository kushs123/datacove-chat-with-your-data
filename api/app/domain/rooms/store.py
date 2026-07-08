"""In-memory room store, scoped by account_id — the isolation boundary in code.

`get` refuses to return a room that belongs to a different account, so nothing can
read across rooms/accounts. Swap this for a real repository later; the interface stays.
A demo room is seeded for the `dev` account so the API is usable immediately.
"""
from __future__ import annotations

import uuid

from app.domain.agents import onboarding
from app.domain.connectors.catalog import CONNECTORS, tables_for
from app.domain.errors import NotFoundError
from app.domain.rooms.models import Room, Source


class RoomStore:
    def __init__(self) -> None:
        self._rooms: dict[str, Room] = {}
        self._seed_demo()

    def list_for_account(self, account_id: str) -> list[Room]:
        return [r for r in self._rooms.values() if r.account_id == account_id]

    def count_for_account(self, account_id: str) -> int:
        return sum(1 for r in self._rooms.values() if r.account_id == account_id)

    def get(self, account_id: str, room_id: str) -> Room:
        room = self._rooms.get(room_id)
        if room is None or room.account_id != account_id:
            raise NotFoundError(f"Room '{room_id}' not found.")
        return room

    def add(self, room: Room) -> Room:
        self._rooms[room.id] = room
        return room

    @staticmethod
    def new_id() -> str:
        return "room_" + uuid.uuid4().hex[:8]

    # ── seed ──
    def _seed_demo(self) -> None:
        room = Room(
            id="demo", account_id="dev", name="Acme — Revenue",
            description="Production Postgres + the analytics warehouse in Snowflake.",
            system_prompt="You are the analytics assistant for the Acme — Revenue room.",
        )
        for kind, host in [("postgres", "db.acme.internal"), ("snowflake", "acme-xy12345")]:
            sid = "src_" + uuid.uuid4().hex[:6]
            room.sources.append(
                Source(id=sid, kind=kind, host=host, table_count=len(tables_for(kind)))
            )
            room.selected_tables += [
                f"{sid}::{t.schema_name}.{t.name}" for t in tables_for(kind) if t.recommended
            ]
        room.semantic = onboarding.build_semantic_layer(room)
        room.save_version("Initial draft built from the semantic layer", "Onboarding agent", "draft")
        self._rooms[room.id] = room
        _ = CONNECTORS  # touch to keep import meaningful


rooms = RoomStore()
