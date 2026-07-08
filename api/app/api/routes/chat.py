"""Chat endpoint — ask a question within one room. Enforces the plan's question quota
(the metered part of pricing), then hands off to the query agent."""
from __future__ import annotations

from fastapi import APIRouter
from pydantic import BaseModel

from app.api.deps import CurrentAccount, plan_for
from app.domain import plans
from app.domain.accounts import accounts
from app.domain.agents import query
from app.domain.rooms.store import rooms as store

router = APIRouter(prefix="/chat", tags=["chat"])


class Ask(BaseModel):
    question: str


@router.post("/{room_id}")
def ask(room_id: str, body: Ask, account: CurrentAccount) -> dict:
    room = store.get(account.id, room_id)  # scoped — isolation enforced here
    plan = plan_for(account)

    # Question cap = the metered lever in pricing. Check before spending an LLM call.
    plans.check_question_quota(plan, account.questions_used)

    answer = query.answer(room, body.question)
    accounts.increment_questions(account.id)  # only count a successful answer

    return answer.model_dump() | {"questions_remaining": account.questions_remaining()}
