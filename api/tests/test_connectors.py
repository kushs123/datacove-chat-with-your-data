"""Connector plug-in architecture tests — no live warehouse anywhere in here."""
import time

import pytest
from fastapi.testclient import TestClient
from pydantic import BaseModel, ValidationError as PydanticValidationError

from app.domain.connectors import CONNECTOR_IMPLS, get_impl
from app.domain.connectors.base import BaseConnector, ConnectorError, RawTable
from app.domain.connectors.snowflake import (
    SnowflakeConnector,
    SnowflakeCredentials,
    _connect_kwargs,
    _is_recommended,
)
from app.domain.connectors.store import ConnectionStore, connections
from app.domain.errors import NotFoundError
from app.main import app


class FakeCreds(BaseModel):
    host: str
    password: str = ""


class FakeConnector(BaseConnector):
    kind = "fake"
    credentials_model = FakeCreds

    # knobs for tests
    fail_with: Exception | None = None
    sleep_s: float = 0.0
    raw_tables: list[RawTable] = [
        RawTable(schema_name="analytics", name="events", rows=10, columns=3, recommended=True),
        RawTable(schema_name="SNOWFLAKE.x", name="junk", recommended=False),
    ]

    def _connect(self):
        if self.sleep_s:
            time.sleep(self.sleep_s)
        if self.fail_with is not None:
            raise self.fail_with
        return object()

    def _probe(self, conn):  # no real cursor on a fake
        pass

    def _list_tables(self, conn):
        return list(self.raw_tables)


def make(creds: dict | None = None) -> FakeConnector:
    return FakeConnector(FakeCreds(**(creds or {"host": "h", "password": "hunter2"})))


def test_test_succeeds_silently():
    make().test()  # no exception == success


def test_list_tables_shapes_by_alias():
    tables = make().list_tables()
    dumped = [t.model_dump(by_alias=True) for t in tables]
    assert dumped[0] == {"schema": "analytics", "name": "events",
                         "rows": 10, "columns": 3, "recommended": True}
    assert dumped[1]["recommended"] is False and dumped[1]["rows"] == 0


def test_driver_error_becomes_connector_error_with_502():
    c = make()
    c.fail_with = RuntimeError("login denied for hunter2")
    with pytest.raises(ConnectorError) as exc:
        c.test()
    assert exc.value.status == 502


def test_error_messages_are_sanitized():
    c = make({"host": "h", "password": "hunter2"})
    c.fail_with = RuntimeError("bad password: hunter2")
    with pytest.raises(ConnectorError) as exc:
        c.test()
    assert "hunter2" not in str(exc.value)


def test_timeout_raises_504():
    c = make()
    c.sleep_s = 0.5
    c._timeout = lambda: 0.1  # type: ignore[method-assign]
    with pytest.raises(ConnectorError) as exc:
        c.test()
    assert exc.value.status == 504


def test_registry_lookup():
    assert get_impl("definitely-not-a-kind") is None
    CONNECTOR_IMPLS["fake"] = FakeConnector
    try:
        assert get_impl("fake") is FakeConnector
    finally:
        del CONNECTOR_IMPLS["fake"]


def test_connection_store_roundtrip():
    store = ConnectionStore()
    creds = FakeCreds(host="h", password="p")
    cid = store.add("fake", creds)
    kind, back = store.get(cid)
    assert kind == "fake" and back is creds and len(cid) == 32


def test_connection_store_missing_id():
    with pytest.raises(NotFoundError):
        ConnectionStore().get("nope")


client = TestClient(app)


@pytest.fixture
def fake_registered():
    CONNECTOR_IMPLS["fake"] = FakeConnector
    FakeConnector.fail_with = None
    FakeConnector.sleep_s = 0.0
    yield
    del CONNECTOR_IMPLS["fake"]
    FakeConnector.fail_with = None
    FakeConnector.sleep_s = 0.0


def test_unregistered_kind_is_501():
    res = client.post("/connectors/postgres/test", json={"host": "h"})
    assert res.status_code == 501
    assert "not live yet" in res.json()["detail"]


def test_invalid_credentials_shape_is_422(fake_registered):
    res = client.post("/connectors/fake/test", json={})  # missing required "host"
    assert res.status_code == 422


def test_test_endpoint_ok(fake_registered):
    res = client.post("/connectors/fake/test", json={"host": "h"})
    assert res.status_code == 200 and res.json() == {"ok": True}


def test_upstream_failure_is_502_and_sanitized(fake_registered):
    FakeConnector.fail_with = RuntimeError("denied for hunter2")
    res = client.post("/connectors/fake/test", json={"host": "h", "password": "hunter2"})
    assert res.status_code == 502
    assert "hunter2" not in res.json()["detail"]


def test_tables_endpoint_returns_tables_and_stores_connection(fake_registered):
    res = client.post("/connectors/fake/tables", json={"host": "h"})
    assert res.status_code == 200
    body = res.json()
    assert body["tables"][0] == {"schema": "analytics", "name": "events",
                                 "rows": 10, "columns": 3, "recommended": True}
    kind, creds = connections.get(body["connection_id"])
    assert kind == "fake" and creds.host == "h"


def test_list_connectors_reports_live_flag(fake_registered):
    listed = {c["kind"]: c for c in client.get("/connectors").json()}
    assert listed["snowflake"]["live"] is True  # flips in Task 4
    assert listed["postgres"]["live"] is False


def sf(**over) -> SnowflakeCredentials:
    base = {"account": "org-acct", "user": "kush", "authMethod": "password",
            "password": "pw", "warehouse": "WH", "database": "LEDGER"}
    return SnowflakeCredentials.model_validate({**base, **over})


def test_snowflake_password_required_for_password_auth():
    with pytest.raises(PydanticValidationError):
        sf(password="")


def test_snowflake_keypair_requires_private_key():
    with pytest.raises(PydanticValidationError):
        sf(authMethod="keypair", password="")
    ok = sf(authMethod="keypair", password="", privateKey="-----BEGIN PRIVATE KEY-----")
    assert ok.auth_method == "keypair"


def test_snowflake_connect_kwargs_password():
    kw = _connect_kwargs(sf(role="RO"))
    assert kw["account"] == "org-acct" and kw["password"] == "pw"
    assert kw["warehouse"] == "WH" and kw["role"] == "RO"
    assert "authenticator" not in kw


def test_snowflake_connect_kwargs_sso():
    kw = _connect_kwargs(sf(authMethod="externalbrowser", password=""))
    assert kw["authenticator"] == "externalbrowser"
    assert "password" not in kw


def test_snowflake_sso_gets_long_timeout():
    assert SnowflakeConnector(sf())._timeout() == 15
    assert SnowflakeConnector(sf(authMethod="externalbrowser", password=""))._timeout() == 60


def test_recommended_filters_system_and_sample_dbs():
    assert _is_recommended("LEDGER") is True
    assert _is_recommended("SNOWFLAKE") is False
    assert _is_recommended("SNOWFLAKE_SAMPLE_DATA") is False


def test_snowflake_is_registered():
    assert get_impl("snowflake") is SnowflakeConnector
    listed = {c["kind"]: c for c in client.get("/connectors").json()}
    assert listed["snowflake"]["live"] is True
