"""Once-a-minute housekeeping."""

import logging

from apscheduler.schedulers.background import BackgroundScheduler
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.config import get_settings
from app.core.rules import rules
from app.db.session import SessionLocal
from app.models import Charger
from app.services import availability, booking, events, sessions, status

log = logging.getLogger(__name__)


def run_once(db: Session) -> dict[str, int]:
    expired = booking.expire_overdue(db)
    events.commit(db)
    closed = sessions.close_overdue(db)
    events.commit(db)
    # Time alone changes statuses too (a slot coming up makes a charger "reserved").
    for charger_id in db.scalars(select(Charger.id).order_by(Charger.id)).all():
        status.refresh(db, availability.lock_charger(db, charger_id))
        events.commit(db)
    return {"expired": expired, "closed": closed}


def _job() -> None:
    try:
        with SessionLocal() as db:
            result = run_once(db)
        if any(result.values()):
            log.info("housekeeping: %s", result)
    except Exception:
        log.exception("housekeeping failed; will retry next minute")


def start_scheduler() -> BackgroundScheduler:
    scheduler = BackgroundScheduler(timezone="UTC")
    scheduler.add_job(
        _job, "interval", seconds=rules.job_interval_seconds, max_instances=1, coalesce=True
    )
    settings = get_settings()
    if settings.EXHIBITION_DATE and settings.ENV.lower() in {"dev", "pilot"}:
        from app.demo.exhibition import refresh_exhibition

        scheduler.add_job(
            refresh_exhibition,
            "interval",
            args=[settings.EXHIBITION_DATE],
            seconds=60,
            next_run_time=clock.now(),
            max_instances=1,
            coalesce=True,
        )
    scheduler.start()
    return scheduler
