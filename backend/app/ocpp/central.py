"""Minimal OCPP 1.6J central system. Each charger here has a single connector."""

import asyncio
import logging
import re
from collections.abc import Callable

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from ocpp.routing import on
from ocpp.v16 import ChargePoint, call_result
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.db.session import SessionLocal
from app.models import Charger, ChargingSession
from app.models.enums import ChargerStatus
from app.ocpp.registry import registry
from app.services import availability, events, faults, sessions, status, walkin

log = logging.getLogger(__name__)
router = APIRouter()

SUBPROTOCOL = "ocpp1.6"
HEARTBEAT_SECONDS = 30
DEFAULT_WALKIN_KWH = 20.0

_BACKEND_TAG = re.compile(r"^S(\d+)(?:-K[\d.]+)?$")
_WALKIN_TAG = re.compile(r"^WALKIN(?:-K(\d+(?:\.\d+)?))?$")


def _find(db: Session, ocpp_id: str) -> Charger | None:
    return db.scalar(select(Charger).where(Charger.ocpp_id == ocpp_id))


async def _in_db(ocpp_id: str, work: Callable[[Session, Charger], object]):
    """Run blocking database work off the event loop, then commit."""

    def run():
        with SessionLocal() as db:
            charger = availability.lock_charger(db, _find(db, ocpp_id).id)
            charger.last_seen_at = clock.now()
            result = work(db, charger)
            events.commit(db)
            return result

    return await asyncio.to_thread(run)


def _session_for(db: Session, charger: Charger, transaction_id: int | None):
    if transaction_id is None:
        return None
    session = db.get(ChargingSession, transaction_id)
    return session if session is not None and session.charger_id == charger.id else None


def _energy_wh(meter_value: list[dict]) -> float | None:
    """Latest energy register reading, in Wh."""
    reading = None
    for entry in meter_value:
        for sample in entry.get("sampled_value", []):
            measurand = sample.get("measurand", "Energy.Active.Import.Register")
            if measurand == "Energy.Active.Import.Register":
                scale = 1000 if sample.get("unit") == "kWh" else 1
                reading = float(sample["value"]) * scale
    return reading


class CentralChargePoint(ChargePoint):
    def __init__(self, ocpp_id: str, connection) -> None:
        super().__init__(ocpp_id, connection)
        self._reported_fault = False

    @on("BootNotification")
    async def on_boot(self, **_):
        def work(db, charger):
            if charger.status == ChargerStatus.OFFLINE:
                status.restore(db, charger)

        await _in_db(self.id, work)
        return call_result.BootNotification(
            current_time=clock.now().isoformat(), interval=HEARTBEAT_SECONDS, status="Accepted"
        )

    @on("Heartbeat")
    async def on_heartbeat(self):
        await _in_db(self.id, lambda db, charger: None)
        return call_result.Heartbeat(current_time=clock.now().isoformat())

    @on("StatusNotification")
    async def on_status(self, status: str, **_):
        reported = status
        # A "back to available" report only clears a fault this charger itself raised,
        # so reconnecting does not undo an operator's manual fault.
        recovered = self._reported_fault and reported == "Available"

        def work(db, charger):
            if reported in ("Preparing", "Charging", "SuspendedEV", "SuspendedEVSE", "Finishing"):
                charger.bay_occupied_since = charger.bay_occupied_since or clock.now()
            elif reported == "Available" and availability.open_session(db, charger.id) is None:
                sessions.release_bay(db, charger)
            if reported == "Faulted":
                faults.report_fault(db, charger.id)
            elif recovered:
                faults.repair(db, charger.id)
            else:
                _sync(db, charger)

        await _in_db(self.id, work)
        if reported == "Faulted":
            self._reported_fault = True
        elif recovered:
            self._reported_fault = False
        return call_result.StatusNotification()

    @on("StartTransaction")
    async def on_start(self, id_tag: str, meter_start: int, **_):
        def work(db, charger) -> tuple[int, str]:
            if match := _BACKEND_TAG.match(id_tag):
                session = _session_for(db, charger, int(match[1]))
                if session is None or session.ended_at is not None:
                    return 0, "Invalid"
            elif match := _WALKIN_TAG.match(id_tag):
                kwh = float(match[1] or DEFAULT_WALKIN_KWH)
                session, reason = walkin.start_on_charger(db, charger.id, kwh)
                if session is None:
                    log.info("walk-in refused at %s: %s", charger.ocpp_id, reason)
                    return 0, "Blocked"
            else:
                return 0, "Invalid"
            session.meter_start_wh = meter_start
            return session.id, "Accepted"

        transaction_id, outcome = await _in_db(self.id, work)
        return call_result.StartTransaction(
            transaction_id=transaction_id, id_tag_info={"status": outcome}
        )

    @on("MeterValues")
    async def on_meter(self, meter_value: list, transaction_id: int | None = None, **_):
        def work(db, charger):
            session = _session_for(db, charger, transaction_id)
            reading = _energy_wh(meter_value)
            if session is None or session.ended_at is not None or reading is None:
                return
            sessions.set_energy(charger, session, (reading - (session.meter_start_wh or 0)) / 1000)
            events.queue_event(
                db,
                "session",
                charger.station_id,
                session_id=session.id,
                charger_id=charger.id,
                change="meter",
                walk_in=session.is_walk_in,
                energy_kwh=session.energy_kwh,
            )

        await _in_db(self.id, work)
        return call_result.MeterValues()

    @on("StopTransaction")
    async def on_stop(self, meter_stop: int, transaction_id: int, reason=None, **_):
        def work(db, charger):
            session = _session_for(db, charger, transaction_id)
            if session is None:
                return
            cause = getattr(reason, "value", reason)
            if cause in {"EmergencyStop", "PowerLoss", "Reboot", "HardReset"}:
                session.failure_reason = session.failure_reason or cause
            energy = (meter_stop - (session.meter_start_wh or 0)) / 1000
            if session.ended_at is None:
                sessions.close(db, session, clock.now(), energy)
            else:
                # The final reading may arrive after the scheduler closes the session.
                sessions.reconcile_final_meter(db, charger, session, energy)

        await _in_db(self.id, work)
        return call_result.StopTransaction()


def _sync(db: Session, charger: Charger) -> None:
    if charger.status == ChargerStatus.OFFLINE:
        status.restore(db, charger)
    else:
        status.refresh(db, charger)


class _Connection:
    """Gives the `ocpp` library the send/recv interface it expects."""

    def __init__(self, websocket: WebSocket) -> None:
        self._websocket = websocket

    async def recv(self) -> str:
        return await self._websocket.receive_text()

    async def send(self, message: str) -> None:
        await self._websocket.send_text(message)


def _exists(ocpp_id: str) -> bool:
    with SessionLocal() as db:
        return _find(db, ocpp_id) is not None


@router.websocket("/ocpp/{ocpp_id}")
async def ocpp_endpoint(websocket: WebSocket, ocpp_id: str) -> None:
    import secrets

    from app.core.config import get_settings

    config = get_settings()
    if config.EXHIBITION_MODE:
        token = config.SIM_TOKEN
        if not token or not secrets.compare_digest(
            websocket.headers.get("x-sim-token", "").encode(), token.get_secret_value().encode()
        ):
            await websocket.close(code=1008)
            return
    if not await asyncio.to_thread(_exists, ocpp_id):
        log.warning("rejected unknown charger %s", ocpp_id)
        await websocket.close(code=1008)
        return
    offered = websocket.scope.get("subprotocols", [])
    await websocket.accept(subprotocol=SUBPROTOCOL if SUBPROTOCOL in offered else None)
    charge_point = CentralChargePoint(ocpp_id, _Connection(websocket))
    registry.add(ocpp_id, charge_point)
    log.info("charger connected: %s", ocpp_id)
    try:
        await charge_point.start()
    except WebSocketDisconnect:
        pass
    finally:
        if registry.remove(ocpp_id, charge_point):
            log.info("charger disconnected: %s", ocpp_id)

            def offline(db, charger):
                if charger.status != ChargerStatus.FAULTY:
                    status.set_status(db, charger, ChargerStatus.OFFLINE)

            await _in_db(ocpp_id, offline)
