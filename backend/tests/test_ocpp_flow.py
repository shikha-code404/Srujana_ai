"""A simulated charger talks OCPP to a really running backend."""

import asyncio
import socket
import sys
import threading
import time
from pathlib import Path

import httpx
import pytest
import uvicorn
import websockets
from helpers import at, charger, station, user
from sqlalchemy import select

from app.main import app
from app.models import ChargingSession, Reservation
from app.models.enums import ChargerStatus, ReservationStatus

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "simulator"))
from charger_sim import SimulatedCharger  # noqa: E402


@pytest.fixture
def server(live_db):
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        port = probe.getsockname()[1]
    instance = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=port, log_level="warning"))
    thread = threading.Thread(target=instance.run, daemon=True)
    thread.start()
    deadline = time.monotonic() + 15
    while not instance.started:
        assert time.monotonic() < deadline, "server did not start"
        time.sleep(0.05)
    yield f"127.0.0.1:{port}"
    instance.should_exit = True
    thread.join(timeout=15)


async def _eventually(check, timeout=20):
    deadline = time.monotonic() + timeout
    while not (value := check()):
        assert time.monotonic() < deadline, "timed out"
        await asyncio.sleep(0.05)
    return value


def test_boot_remote_start_meter_values_stop(server, live_db, clock, published):
    with live_db() as db:
        station_id = station(db, "Lonavala").id
        l1 = charger(db, "L1", "Lonavala")

    def charger_status():
        with live_db() as db:
            return charger(db, "L1", "Lonavala").status

    def ended_session():
        with live_db() as db:
            return db.scalar(select(ChargingSession).where(ChargingSession.ended_at.is_not(None)))

    async def scenario():
        url = f"ws://{server}/ocpp/{l1.ocpp_id}"
        async with websockets.connect(url, subprotocols=["ocpp1.6"]) as ws:
            sim = SimulatedCharger(l1.ocpp_id, ws, l1.power_kw, speed=3600, interval=0.05)
            receiver = asyncio.create_task(sim.start())
            await sim.boot()

            async with httpx.AsyncClient(base_url=f"http://{server}/api/v1") as api:
                login = await api.post(
                    "/auth/login", json={"email": "rahul@demo", "password": "demo1234"}
                )
                headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
                body = {
                    "station_id": station_id,
                    "connector": "CCS2",
                    "slot_start": at(14, 15).isoformat(),
                }
                booked = (await api.post("/reservations", json=body, headers=headers)).json()
                reservation = booked["reservation"]
                assert reservation["charger_code"] == "L1"
                checked_in = await api.post(
                    f"/reservations/{reservation['id']}/check-in",
                    json={"qr_token": reservation["qr_token"]},
                    headers=headers,
                )
                assert checked_in.status_code == 200, checked_in.text

            session = await _eventually(ended_session)
            await _eventually(lambda: not sim.busy)
            assert charger_status() == ChargerStatus.AVAILABLE
            receiver.cancel()
        await _eventually(lambda: charger_status() == ChargerStatus.OFFLINE)
        return session, reservation["id"]

    session, reservation_id = asyncio.run(scenario())

    with live_db() as db:
        assert session.reservation_id == reservation_id
        assert session.user_id == user(db, "rahul@demo").id
        assert db.get(Reservation, reservation_id).status == ReservationStatus.COMPLETED
    assert not session.is_walk_in
    assert session.meter_start_wh == 0
    assert 10 <= session.energy_kwh <= 30  # the simulator's target for booked sessions
    assert float(session.revenue) == pytest.approx(session.energy_kwh * 22, abs=0.01)
    assert any(m["type"] == "session" and m["change"] == "meter" for m in published)
