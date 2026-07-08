"""Tier-control + isolation tests — the enforcement that backs the pricing model."""
from fastapi.testclient import TestClient

from app.domain.accounts import accounts
from app.main import app

client = TestClient(app)


def h(account: str) -> dict:
    return {"X-Account-Id": account}


def set_tier(account: str, tier: str) -> None:
    assert client.post("/account/plan", json={"tier": tier}, headers=h(account)).status_code == 200


def _build_room(account: str, name: str = "R", kind: str = "postgres") -> str:
    rid = client.post("/rooms", json={"name": name}, headers=h(account)).json()["id"]
    client.post(f"/rooms/{rid}/sources", json={"kind": kind}, headers=h(account))
    keys = [t["key"] for t in client.get(f"/rooms/{rid}/tables", headers=h(account)).json()["tables"]
            if t["recommended"]]
    client.put(f"/rooms/{rid}/tables", json={"selected": keys}, headers=h(account))
    client.post(f"/rooms/{rid}/build", headers=h(account))
    return rid


def test_plans_endpoint():
    res = client.get("/plans")
    assert res.status_code == 200
    assert {p["tier"] for p in res.json()} == {"pilot", "team", "business", "enterprise"}


def test_pilot_room_limit():
    a = "acct_rooms"
    set_tier(a, "pilot")
    assert client.post("/rooms", json={"name": "R1"}, headers=h(a)).status_code == 201
    res = client.post("/rooms", json={"name": "R2"}, headers=h(a))
    assert res.status_code == 402 and res.json()["code"] == "limit_exceeded"


def test_pilot_connector_category_gate():
    a = "acct_conn"
    set_tier(a, "pilot")
    rid = client.post("/rooms", json={"name": "R"}, headers=h(a)).json()["id"]
    # snowflake is a warehouse — not allowed on pilot
    blocked = client.post(f"/rooms/{rid}/sources", json={"kind": "snowflake"}, headers=h(a))
    assert blocked.status_code == 402 and blocked.json()["code"] == "feature_not_in_plan"
    # postgres (database) is allowed
    assert client.post(f"/rooms/{rid}/sources", json={"kind": "postgres"}, headers=h(a)).status_code == 201


def test_pilot_source_limit():
    a = "acct_src"
    set_tier(a, "pilot")
    rid = client.post("/rooms", json={"name": "R"}, headers=h(a)).json()["id"]
    assert client.post(f"/rooms/{rid}/sources", json={"kind": "postgres"}, headers=h(a)).status_code == 201
    res = client.post(f"/rooms/{rid}/sources", json={"kind": "csv"}, headers=h(a))
    assert res.status_code == 402 and res.json()["code"] == "limit_exceeded"


def test_question_quota_and_answer():
    a = "acct_quota"
    set_tier(a, "pilot")
    rid = _build_room(a, "Q")
    # a valid ask returns SQL + result and decrements the allowance
    ok = client.post(f"/chat/{rid}", json={"question": "net revenue?"}, headers=h(a))
    assert ok.status_code == 200
    body = ok.json()
    assert body["sql"] and body["result"]["columns"]
    assert body["questions_remaining"] == 99
    # at the cap, the next ask is refused with an upgrade signal
    accounts.get(a).questions_used = 100
    capped = client.post(f"/chat/{rid}", json={"question": "again?"}, headers=h(a))
    assert capped.status_code == 402 and capped.json()["code"] == "limit_exceeded"


def test_feature_gates_pii_and_roles():
    a = "acct_feat"
    set_tier(a, "team")
    rid = client.post("/rooms", json={"name": "F"}, headers=h(a)).json()["id"]
    # PII masking requires business+
    assert client.put(f"/rooms/{rid}/governance", json={"pii_masking": True}, headers=h(a)).status_code == 402
    # the privacy dial (answer_mode) is available on any plan
    dial = client.put(f"/rooms/{rid}/governance", json={"answer_mode": "data_only"}, headers=h(a))
    assert dial.status_code == 200 and dial.json()["answer_mode"] == "data_only"
    # roles (RBAC) gated on team, allowed on business
    assert client.post(f"/rooms/{rid}/members", json={"email": "x@y.com", "role": "admin"}, headers=h(a)).status_code == 402
    set_tier(a, "business")
    assert client.post(f"/rooms/{rid}/members", json={"email": "x@y.com", "role": "admin"}, headers=h(a)).status_code == 201


def test_room_isolation():
    # the seeded demo room belongs to `dev` — another account can't see it
    assert client.get("/rooms/demo", headers=h("intruder")).status_code == 404
    assert client.get("/rooms/demo", headers=h("dev")).status_code == 200


def test_demo_room_multi_source_chat():
    res = client.post("/chat/demo", json={"question": "net revenue by month?"}, headers=h("dev"))
    assert res.status_code == 200
    body = res.json()
    assert body["result"]["columns"] and len(body["sources"]) >= 2  # multi-source room
