"""Accounts (workspaces) — carry the plan tier and usage counters.

In-memory for now; swap for a real store later. A default `dev` account is seeded so
the API is usable immediately. Usage (questions_used) drives the question-cap check.
"""
from __future__ import annotations

from datetime import date

from pydantic import BaseModel, Field

from app.domain.errors import NotFoundError
from app.domain.plans import Tier, get_plan


class Account(BaseModel):
    id: str
    name: str
    tier: Tier = Tier.business
    questions_used: int = 0
    period: str = Field(default_factory=lambda: date.today().strftime("%Y-%m"))

    def questions_remaining(self) -> int | None:
        cap = get_plan(self.tier).entitlements.monthly_question_limit
        return None if cap is None else max(0, cap - self.questions_used)


class AccountStore:
    def __init__(self) -> None:
        self._accounts: dict[str, Account] = {}
        # Seed a dev account on the Business plan so most features are demoable.
        self._accounts["dev"] = Account(id="dev", name="DataCove Dev", tier=Tier.business)

    def get(self, account_id: str) -> Account:
        acct = self._accounts.get(account_id)
        if acct is None:
            raise NotFoundError(f"Unknown account '{account_id}'.")
        return acct

    def get_or_create(self, account_id: str) -> Account:
        if account_id not in self._accounts:
            self._accounts[account_id] = Account(id=account_id, name=account_id)
        return self._accounts[account_id]

    def set_tier(self, account_id: str, tier: Tier) -> Account:
        acct = self.get(account_id)
        acct.tier = tier
        return acct

    def increment_questions(self, account_id: str, by: int = 1) -> None:
        self.get(account_id).questions_used += by


accounts = AccountStore()
