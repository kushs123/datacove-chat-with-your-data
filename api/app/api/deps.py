"""Shared request dependencies: resolve the calling account and its plan.

The account arrives via the `X-Account-Id` header (defaults to `dev`). In production
this becomes real auth (SSO/JWT); the rest of the code only depends on `Account`.
"""
from __future__ import annotations

from typing import Annotated

from fastapi import Depends, Header

from app.domain.accounts import Account, accounts
from app.domain.plans import Plan, get_plan


def get_account(x_account_id: str | None = Header(default="dev")) -> Account:
    return accounts.get_or_create(x_account_id or "dev")


CurrentAccount = Annotated[Account, Depends(get_account)]


def plan_for(account: Account) -> Plan:
    return get_plan(account.tier)
