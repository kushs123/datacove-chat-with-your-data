"""Data-room endpoints. Every route is scoped to the caller's account (isolation) and
enforces the plan's entitlements before gated actions."""
from __future__ import annotations

import uuid

from fastapi import APIRouter
from pydantic import BaseModel

from app.api.deps import CurrentAccount, plan_for
from app.domain import plans
from app.domain.agents import onboarding
from app.domain.connectors.catalog import get_info, tables_for, test_connection
from app.domain.errors import ConflictError
from app.domain.rooms.models import Member, Room, Source
from app.domain.rooms.store import rooms as store

router = APIRouter(prefix="/rooms", tags=["rooms"])


# ── serialization helpers ────────────────────────────────────────────────
def _summary(r: Room) -> dict:
    return {
        "id": r.id, "name": r.name, "description": r.description, "status": r.status,
        "sources": [s.kind for s in r.sources], "table_count": len(r.selected_tables),
        "kpi_count": len(r.semantic.kpis), "version": max((v.version for v in r.versions), default=0),
    }


def _detail(r: Room) -> dict:
    return r.model_dump() | {"status": r.status}


# ── rooms ─────────────────────────────────────────────────────────────────
class CreateRoom(BaseModel):
    name: str
    description: str = ""


@router.get("")
def list_rooms(account: CurrentAccount) -> list[dict]:
    return [_summary(r) for r in store.list_for_account(account.id)]


@router.post("", status_code=201)
def create_room(body: CreateRoom, account: CurrentAccount) -> dict:
    plans.check_room_limit(plan_for(account), store.count_for_account(account.id))
    room = Room(id=store.new_id(), account_id=account.id, name=body.name, description=body.description)
    store.add(room)
    return _detail(room)


@router.get("/{room_id}")
def get_room(room_id: str, account: CurrentAccount) -> dict:
    return _detail(store.get(account.id, room_id))


class UpdateRoom(BaseModel):
    name: str | None = None
    description: str | None = None
    system_prompt: str | None = None
    user_prompt: str | None = None


@router.patch("/{room_id}")
def update_room(room_id: str, body: UpdateRoom, account: CurrentAccount) -> dict:
    room = store.get(account.id, room_id)
    for field, value in body.model_dump(exclude_none=True).items():
        setattr(room, field, value)
    return _detail(room)


# ── sources ────────────────────────────────────────────────────────────────
class AddSource(BaseModel):
    kind: str
    host: str = ""
    config: dict = {}


@router.post("/{room_id}/sources", status_code=201)
def add_source(room_id: str, body: AddSource, account: CurrentAccount) -> Source:
    room = store.get(account.id, room_id)
    plan = plan_for(account)
    info = get_info(body.kind)
    plans.check_source_limit(plan, len(room.sources))
    plans.check_connector_category(plan, info.category, info.label)
    test_connection(body.kind, body.config)  # mock; validates kind
    source = Source(
        id="src_" + uuid.uuid4().hex[:6], kind=body.kind,
        host=body.host or info.label, table_count=len(tables_for(body.kind)),
    )
    room.sources.append(source)
    return source


# ── tables (introspection + selection) ───────────────────────────────────
@router.get("/{room_id}/tables")
def list_tables(room_id: str, account: CurrentAccount) -> dict:
    room = store.get(account.id, room_id)
    selected = set(room.selected_tables)
    out = []
    for s in room.sources:
        for t in tables_for(s.kind):
            key = f"{s.id}::{t.schema_name}.{t.name}"
            out.append({
                "key": key, "source_id": s.id, "kind": s.kind, "schema": t.schema_name,
                "table": t.name, "rows": t.rows, "columns": t.columns,
                "recommended": t.recommended, "selected": key in selected,
            })
    return {"tables": out, "selected": room.selected_tables}


class SelectTables(BaseModel):
    selected: list[str]


@router.put("/{room_id}/tables")
def select_tables(room_id: str, body: SelectTables, account: CurrentAccount) -> dict:
    room = store.get(account.id, room_id)
    valid = {
        f"{s.id}::{t.schema_name}.{t.name}" for s in room.sources for t in tables_for(s.kind)
    }
    room.selected_tables = [k for k in body.selected if k in valid]
    return {"selected": room.selected_tables}


# ── semantic layer ──────────────────────────────────────────────────────────
@router.post("/{room_id}/build")
def build(room_id: str, account: CurrentAccount) -> dict:
    room = store.get(account.id, room_id)
    if not room.selected_tables:
        raise ConflictError("Select at least one table before building the semantic layer.")
    room.semantic = onboarding.build_semantic_layer(room)
    return room.semantic.model_dump() | {"status": room.status}


@router.get("/{room_id}/semantic")
def get_semantic(room_id: str, account: CurrentAccount) -> dict:
    room = store.get(account.id, room_id)
    return room.semantic.model_dump() | {"status": room.status}


class Confirm(BaseModel):
    id: str
    answer: str


@router.post("/{room_id}/semantic/confirm")
def confirm(room_id: str, body: Confirm, account: CurrentAccount) -> dict:
    room = store.get(account.id, room_id)
    onboarding.resolve(room.semantic, body.id, body.answer)
    return room.semantic.model_dump() | {"status": room.status}


# ── versions ─────────────────────────────────────────────────────────────────
@router.get("/{room_id}/versions")
def list_versions(room_id: str, account: CurrentAccount) -> list[dict]:
    return [v.model_dump() for v in store.get(account.id, room_id).versions]


class SaveVersion(BaseModel):
    note: str = ""


@router.post("/{room_id}/versions", status_code=201)
def save_version(room_id: str, body: SaveVersion, account: CurrentAccount) -> dict:
    room = store.get(account.id, room_id)
    return room.save_version(body.note, author=account.name).model_dump()


# ── governance (PII controls) & members (roles) — feature-gated ───────────
class GovernanceIn(BaseModel):
    answer_mode: str | None = None
    pii_masking: bool | None = None


@router.put("/{room_id}/governance")
def set_governance(room_id: str, body: GovernanceIn, account: CurrentAccount) -> dict:
    room = store.get(account.id, room_id)
    if body.pii_masking:  # enabling PII masking requires the entitlement
        plans.require_feature(plan_for(account), "pii_controls")
    if body.answer_mode is not None:
        room.governance.answer_mode = body.answer_mode
    if body.pii_masking is not None:
        room.governance.pii_masking = body.pii_masking
    return room.governance.model_dump()


class AddMember(BaseModel):
    email: str
    role: str = "member"


@router.post("/{room_id}/members", status_code=201)
def add_member(room_id: str, body: AddMember, account: CurrentAccount) -> dict:
    room = store.get(account.id, room_id)
    plans.require_feature(plan_for(account), "roles")  # RBAC is a paid feature
    member = Member(email=body.email, role=body.role)
    room.members.append(member)
    return member.model_dump()
