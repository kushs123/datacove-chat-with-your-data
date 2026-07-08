"""Plans, entitlements, and the tier-control checks.

This is the spine of monetization: each plan carries an `Entitlements` bundle, and
every gated action asks a `check_*` / `allows_*` helper before proceeding. `None`
means unlimited. Connector categories gate which source types a plan may connect.
"""
from __future__ import annotations

from enum import Enum

from pydantic import BaseModel

from app.domain.errors import FeatureNotInPlan, LimitExceeded


class Tier(str, Enum):
    pilot = "pilot"
    team = "team"
    business = "business"
    enterprise = "enterprise"


class Entitlements(BaseModel):
    max_rooms: int | None
    max_sources_per_room: int | None
    monthly_question_limit: int | None
    connector_categories: list[str]
    sso: bool
    roles: bool
    pii_controls: bool
    vpc: bool


class Plan(BaseModel):
    tier: Tier
    name: str
    price_label: str
    entitlements: Entitlements


# Connector categories a plan is allowed to connect (see connectors/catalog.py).
_ALL = ["database", "file", "warehouse", "saas"]

PLANS: dict[Tier, Plan] = {
    Tier.pilot: Plan(
        tier=Tier.pilot, name="Pilot", price_label="Free",
        entitlements=Entitlements(
            max_rooms=1, max_sources_per_room=1, monthly_question_limit=100,
            connector_categories=["database", "file"],
            sso=False, roles=False, pii_controls=False, vpc=False,
        ),
    ),
    Tier.team: Plan(
        tier=Tier.team, name="Team", price_label="from $99/mo",
        entitlements=Entitlements(
            max_rooms=5, max_sources_per_room=3, monthly_question_limit=2000,
            connector_categories=["database", "file", "warehouse"],
            sso=False, roles=False, pii_controls=False, vpc=False,
        ),
    ),
    Tier.business: Plan(
        tier=Tier.business, name="Business", price_label="from $499/mo",
        entitlements=Entitlements(
            max_rooms=25, max_sources_per_room=10, monthly_question_limit=10000,
            connector_categories=_ALL,
            sso=True, roles=True, pii_controls=True, vpc=False,
        ),
    ),
    Tier.enterprise: Plan(
        tier=Tier.enterprise, name="Enterprise · VPC", price_label="Custom",
        entitlements=Entitlements(
            max_rooms=None, max_sources_per_room=None, monthly_question_limit=None,
            connector_categories=_ALL,
            sso=True, roles=True, pii_controls=True, vpc=True,
        ),
    ),
}


def get_plan(tier: Tier) -> Plan:
    return PLANS[tier]


# ── enforcement helpers — call these before a gated action ───────────────────
def check_room_limit(plan: Plan, current_rooms: int) -> None:
    cap = plan.entitlements.max_rooms
    if cap is not None and current_rooms >= cap:
        raise LimitExceeded(
            f"The {plan.name} plan allows {cap} data room(s). Upgrade to add more."
        )


def check_source_limit(plan: Plan, current_sources: int) -> None:
    cap = plan.entitlements.max_sources_per_room
    if cap is not None and current_sources >= cap:
        raise LimitExceeded(
            f"The {plan.name} plan allows {cap} source(s) per room. Upgrade to add more."
        )


def check_connector_category(plan: Plan, category: str, kind: str) -> None:
    if category not in plan.entitlements.connector_categories:
        raise FeatureNotInPlan(
            f"Connecting {kind} ({category}) isn't available on the {plan.name} plan."
        )


def check_question_quota(plan: Plan, used: int) -> None:
    cap = plan.entitlements.monthly_question_limit
    if cap is not None and used >= cap:
        raise LimitExceeded(
            f"You've used your {cap} included questions on the {plan.name} plan. "
            "Add credits or upgrade to keep asking."
        )


def require_feature(plan: Plan, feature: str) -> None:
    """feature ∈ {'sso','roles','pii_controls','vpc'}."""
    if not getattr(plan.entitlements, feature):
        label = feature.replace("_", " ").upper() if feature == "sso" else feature.replace("_", " ")
        raise FeatureNotInPlan(
            f"{label.title()} isn't available on the {plan.name} plan."
        )
