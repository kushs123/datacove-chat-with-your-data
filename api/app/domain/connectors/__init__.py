"""Connectors: source adapters, one module per source type.

Adding a new source type means adding a module with a `BaseConnector` subclass
and registering it in `CONNECTOR_IMPLS`. Routes, store, and frontend need no
changes — kinds absent from the registry stay in mock mode.
"""
from app.domain.connectors.base import BaseConnector
from app.domain.connectors.snowflake import SnowflakeConnector

CONNECTOR_IMPLS: dict[str, type[BaseConnector]] = {
    "snowflake": SnowflakeConnector,
}


def get_impl(kind: str) -> type[BaseConnector] | None:
    return CONNECTOR_IMPLS.get(kind)
