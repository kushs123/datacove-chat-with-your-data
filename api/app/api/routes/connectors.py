"""Connector catalog + generic live-connection endpoints.

Handlers are kind-agnostic: they dispatch through the registry and never name a
specific connector. Kinds absent from the registry return 501 and stay mocked.
"""
from __future__ import annotations

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ValidationError

from app.api.deps import CurrentAccount, plan_for
from app.domain.connectors import get_impl
from app.domain.connectors.base import BaseConnector, ConnectorError
from app.domain.connectors.catalog import CONNECTORS
from app.domain.connectors.store import connections

router = APIRouter(prefix="/connectors", tags=["connectors"])


@router.get("")
def list_connectors(account: CurrentAccount) -> list[dict]:
    allowed = set(plan_for(account).entitlements.connector_categories)
    return [
        {"kind": c.kind, "label": c.label, "category": c.category,
         "allowed": c.category in allowed, "live": get_impl(c.kind) is not None}
        for c in CONNECTORS.values()
    ]


def _build(kind: str, values: dict) -> tuple[BaseConnector, BaseModel]:
    impl = get_impl(kind)
    if impl is None:
        raise HTTPException(501, f"'{kind}' is not live yet — coming soon.")
    try:
        creds = impl.credentials_model.model_validate(values)
    except ValidationError as e:
        raise HTTPException(422, e.errors(include_url=False, include_input=False)) from None
    return impl(creds), creds


@router.post("/{kind}/test")
def test_connector(kind: str, values: dict) -> dict:
    connector, _ = _build(kind, values)
    try:
        connector.test()
    except ConnectorError as e:
        raise HTTPException(e.status, str(e)) from None
    return {"ok": True}


@router.post("/{kind}/tables")
def connector_tables(kind: str, values: dict) -> dict:
    connector, creds = _build(kind, values)
    try:
        tables = connector.list_tables()
    except ConnectorError as e:
        raise HTTPException(e.status, str(e)) from None
    return {
        "connection_id": connections.add(kind, creds),
        "tables": [t.model_dump(by_alias=True) for t in tables],
    }
