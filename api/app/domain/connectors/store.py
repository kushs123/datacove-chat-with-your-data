"""In-memory store of live connections: connection_id -> (kind, credentials).

Lost on API restart by design; the wizard treats a missing id as "reconnect
needed". Credentials never touch disk or logs.
"""
from __future__ import annotations

from uuid import uuid4

from pydantic import BaseModel

from app.domain.errors import NotFoundError


class ConnectionStore:
    def __init__(self) -> None:
        self._by_id: dict[str, tuple[str, BaseModel]] = {}

    def add(self, kind: str, credentials: BaseModel) -> str:
        connection_id = uuid4().hex
        self._by_id[connection_id] = (kind, credentials)
        return connection_id

    def get(self, connection_id: str) -> tuple[str, BaseModel]:
        entry = self._by_id.get(connection_id)
        if entry is None:
            raise NotFoundError("Connection not found — reconnect the source.")
        return entry


connections = ConnectionStore()
