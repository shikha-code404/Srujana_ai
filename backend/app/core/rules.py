"""Every booking number lives here (PoC defaults)."""

from dataclasses import dataclass
from datetime import timedelta
from decimal import Decimal


@dataclass(frozen=True)
class BookingRules:
    slot_minutes: int = 30
    slot_alignment_minutes: int = 15  # slots may start on any quarter hour
    min_lead_minutes: int = 15
    max_lead_minutes: int = 120
    deposit_amount: Decimal = Decimal("100.00")
    grace_minutes: int = 10
    checkin_opens_before_minutes: int = 15
    walkin_buffer_minutes: int = 5
    walkin_time_factor: float = 1.1
    reserved_lead_minutes: int = 15  # a charger shows "reserved" this long before a slot
    job_interval_seconds: int = 60

    @property
    def slot(self) -> timedelta:
        return timedelta(minutes=self.slot_minutes)

    @property
    def grace(self) -> timedelta:
        return timedelta(minutes=self.grace_minutes)

    @property
    def walkin_buffer(self) -> timedelta:
        return timedelta(minutes=self.walkin_buffer_minutes)


rules = BookingRules()
