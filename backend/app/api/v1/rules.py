"""The booking limits and the server's clock, so clients never guess either."""

from datetime import datetime

from fastapi import APIRouter
from pydantic import BaseModel

from app.core import clock
from app.core.rules import rules

router = APIRouter(tags=["rules"])


class RulesOut(BaseModel):
    now: datetime
    slot_minutes: int
    slot_alignment_minutes: int
    min_lead_minutes: int
    max_lead_minutes: int
    deposit_amount: float
    grace_minutes: int
    checkin_opens_before_minutes: int


@router.get("/rules", response_model=RulesOut)
def booking_rules() -> RulesOut:
    return RulesOut(
        now=clock.now(),
        slot_minutes=rules.slot_minutes,
        slot_alignment_minutes=rules.slot_alignment_minutes,
        min_lead_minutes=rules.min_lead_minutes,
        max_lead_minutes=rules.max_lead_minutes,
        deposit_amount=float(rules.deposit_amount),
        grace_minutes=rules.grace_minutes,
        checkin_opens_before_minutes=rules.checkin_opens_before_minutes,
    )
