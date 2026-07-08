"""Plans & account endpoints — expose tiers, entitlements, and current usage."""
from __future__ import annotations

from fastapi import APIRouter
from pydantic import BaseModel

from app.api.deps import CurrentAccount, plan_for
from app.domain.accounts import accounts
from app.domain.plans import PLANS, Plan, Tier

router = APIRouter(tags=["plans"])


@router.get("/plans")
def list_plans() -> list[Plan]:
    return list(PLANS.values())


@router.get("/account")
def get_account_info(account: CurrentAccount) -> dict:
    plan = plan_for(account)
    return {
        "account": account,
        "plan": plan,
        "usage": {
            "questions_used": account.questions_used,
            "questions_remaining": account.questions_remaining(),
            "monthly_question_limit": plan.entitlements.monthly_question_limit,
        },
    }


class SetTier(BaseModel):
    tier: Tier


@router.post("/account/plan")
def set_plan(body: SetTier, account: CurrentAccount) -> dict:
    """Dev convenience: switch the account's tier to exercise the gating."""
    accounts.set_tier(account.id, body.tier)
    return {"tier": body.tier, "plan": plan_for(account)}
