"""The only place a charger's status changes, so history and live events stay complete."""

from datetime import timedelta

from sqlalchemy.orm import Session

from app.core import clock
from app.core.rules import rules
from app.models import Charger, ChargerStatusEvent
from app.models.enums import ChargerStatus, ReservationStatus
from app.services import availability, events


def set_status(db: Session, charger: Charger, status: ChargerStatus) -> None:
    if charger.status == status:
        return
    charger.status = status
    db.add(ChargerStatusEvent(charger_id=charger.id, status=status, at=clock.now()))
    events.queue_event(
        db, "charger_status", charger.station_id, charger_id=charger.id, status=status.value
    )


def derived_status(db: Session, charger: Charger) -> ChargerStatus:
    """Status implied by sessions and reservations: charging > reserved > available."""
    db.flush()
    if availability.open_session(db, charger.id) is not None:
        return ChargerStatus.CHARGING
    if charger.bay_occupied_since is not None:
        return ChargerStatus.OCCUPIED
    now = clock.now()
    upcoming = availability.next_reservation(db, charger.id, now)
    lead = timedelta(minutes=rules.reserved_lead_minutes)
    if (
        upcoming is not None
        and upcoming.status == ReservationStatus.BOOKED
        and upcoming.slot.lower - lead <= now
    ):
        return ChargerStatus.RESERVED
    return ChargerStatus.AVAILABLE


def refresh(db: Session, charger: Charger) -> None:
    """Recompute, leaving faulty and offline alone (they are only cleared explicitly)."""
    if charger.status not in availability.UNUSABLE:
        set_status(db, charger, derived_status(db, charger))


def restore(db: Session, charger: Charger) -> None:
    """Bring a faulty or offline charger back into service."""
    set_status(db, charger, derived_status(db, charger))
