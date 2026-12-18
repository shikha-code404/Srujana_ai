"""Simulated OCPP 1.6J charge points, one per seeded charger. No real hardware involved.

    python charger_sim.py --walkin-rate 0.02 --fault-rate 0.002 --seed 42

Environment: BACKEND_HTTP, BACKEND_WS, SIM_TOKEN, SIM_SPEED (energy flows this many
times faster than real time).
"""

import argparse
import asyncio
import json
import logging
import os
import random
import re
import urllib.request
from datetime import UTC, datetime

import websockets
from ocpp.routing import after, on
from ocpp.v16 import ChargePoint, call, call_result

log = logging.getLogger("simulator")

_REQUESTED_KWH = re.compile(r"-K([\d.]+)$")


def _timestamp() -> str:
    return datetime.now(UTC).isoformat()


class SimulatedCharger(ChargePoint):
    def __init__(
        self,
        ocpp_id: str,
        connection,
        power_kw: float,
        *,
        speed: float = 1.0,
        interval: float = 10.0,
        walkin_rate: float = 0.0,
        fault_rate: float = 0.0,
        rng: random.Random | None = None,
    ) -> None:
        super().__init__(ocpp_id, connection)
        self.power_kw = power_kw
        self.speed = speed
        self.interval = interval
        self.walkin_rate = walkin_rate
        self.fault_rate = fault_rate
        self.rng = rng or random.Random()
        self.meter_wh = 0.0
        self.transaction_id: int | None = None
        self.faulted_ticks = 0
        self._stop = asyncio.Event()
        self._charging: asyncio.Task | None = None

    @property
    def busy(self) -> bool:
        return self._charging is not None and not self._charging.done()

    @on("RemoteStartTransaction")
    async def on_remote_start(self, id_tag: str, **_):
        accepted = not self.busy and not self.faulted_ticks
        return call_result.RemoteStartTransaction(status="Accepted" if accepted else "Rejected")

    @after("RemoteStartTransaction")
    async def after_remote_start(self, id_tag: str, **_):
        if not self.busy and not self.faulted_ticks:
            self.begin(id_tag)

    @on("RemoteStopTransaction")
    async def on_remote_stop(self, transaction_id: int):
        matches = self.busy and transaction_id == self.transaction_id
        if matches:
            self._stop.set()
        return call_result.RemoteStopTransaction(status="Accepted" if matches else "Rejected")

    def begin(self, id_tag: str) -> None:
        self._stop = asyncio.Event()
        self._charging = asyncio.create_task(self.charge(id_tag))

    async def report(self, status: str, error: str = "NoError") -> None:
        await self.call(call.StatusNotification(connector_id=1, error_code=error, status=status))

    async def boot(self) -> None:
        await self.call(
            call.BootNotification(charge_point_model="Simulated", charge_point_vendor="EVConnect")
        )
        await self.report("Available")

    async def charge(self, id_tag: str) -> None:
        match = _REQUESTED_KWH.search(id_tag)
        target_wh = 1000 * (float(match[1]) if match else self.rng.uniform(10, 30))
        await self.report("Preparing")
        start = int(self.meter_wh)
        reply = await self.call(
            call.StartTransaction(
                connector_id=1, id_tag=id_tag, meter_start=start, timestamp=_timestamp()
            )
        )
        if reply is None or reply.id_tag_info["status"] != "Accepted":
            await self.report("Available")
            return
        self.transaction_id = reply.transaction_id
        log.info("%s: transaction %s started", self.id, self.transaction_id)
        await self.report("Charging")
        while self.meter_wh - start < target_wh and not self._stop.is_set():
            try:
                await asyncio.wait_for(self._stop.wait(), self.interval)
                break
            except TimeoutError:
                pass
            step = self.power_kw * 1000 * self.interval * self.speed / 3600
            self.meter_wh = min(self.meter_wh + step, start + target_wh)
            await self.call(
                call.MeterValues(
                    connector_id=1,
                    transaction_id=self.transaction_id,
                    meter_value=[
                        {
                            "timestamp": _timestamp(),
                            "sampled_value": [
                                {
                                    "value": str(int(self.meter_wh)),
                                    "measurand": "Energy.Active.Import.Register",
                                    "unit": "Wh",
                                }
                            ],
                        }
                    ],
                )
            )
        await self.call(
            call.StopTransaction(
                meter_stop=int(self.meter_wh),
                timestamp=_timestamp(),
                transaction_id=self.transaction_id,
            )
        )
        log.info("%s: transaction %s stopped", self.id, self.transaction_id)
        self.transaction_id = None
        if not self.faulted_ticks:
            await self.report("Available")

    async def tick(self) -> None:
        """Random faults and walk-in customers, driven by the seeded generator."""
        await self.call(call.Heartbeat())
        if self.faulted_ticks:
            self.faulted_ticks -= 1
            if not self.faulted_ticks:
                await self.report("Available")
            return
        if self.rng.random() < self.fault_rate:
            self.faulted_ticks = self.rng.randint(3, 12)
            self._stop.set()
            await self.report("Faulted", "OtherError")
        elif not self.busy and self.rng.random() < self.walkin_rate:
            self.begin(f"WALKIN-K{self.rng.choice((10, 20, 30))}")

    async def run(self) -> None:
        await self.boot()
        log.info("%s: connected", self.id)
        while True:
            await asyncio.sleep(self.interval)
            await self.tick()


async def serve(ocpp_id: str, power_kw: float, url: str, args: argparse.Namespace) -> None:
    """Keep one charger connected, reconnecting if the backend restarts."""
    rng = random.Random(f"{args.seed}:{ocpp_id}") if args.seed is not None else random.Random()
    while True:
        try:
            async with websockets.connect(f"{url}/ocpp/{ocpp_id}", subprotocols=["ocpp1.6"], additional_headers={"X-Sim-Token": os.environ.get("SIM_TOKEN", "")}) as ws:
                charger = SimulatedCharger(
                    ocpp_id,
                    ws,
                    power_kw,
                    speed=args.speed,
                    walkin_rate=args.walkin_rate,
                    fault_rate=args.fault_rate,
                    rng=rng,
                )
                tasks = [asyncio.create_task(charger.start()), asyncio.create_task(charger.run())]
                try:
                    done, _ = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
                    for task in done:
                        task.result()
                finally:
                    for task in tasks:
                        task.cancel()
        except Exception as exc:
            log.warning("%s: %s; reconnecting in 5 s", ocpp_id, type(exc).__name__)
        await asyncio.sleep(5)


def fetch_chargers(base_url: str, token: str) -> list[dict]:
    request = urllib.request.Request(
        f"{base_url}/api/v1/ocpp/chargers", headers={"X-Sim-Token": token}
    )
    with urllib.request.urlopen(request, timeout=10) as response:
        return json.load(response)


async def main(args: argparse.Namespace) -> None:
    http = os.environ.get("BACKEND_HTTP", "http://localhost:8000")
    ws = os.environ.get("BACKEND_WS", "ws://localhost:8000")
    token = os.environ.get("SIM_TOKEN", "")
    running: dict[str, asyncio.Task] = {}
    try:
        while True:
            try:
                chargers = await asyncio.to_thread(fetch_chargers, http, token)
            except OSError as exc:
                log.info("waiting for the backend (%s)", exc)
            else:
                if not running and chargers:
                    log.info("simulator ready: %d chargers, speed x%g", len(chargers), args.speed)
                for charger in chargers:
                    ocpp_id = charger["ocpp_id"]
                    if ocpp_id not in running:
                        running[ocpp_id] = asyncio.create_task(
                            serve(ocpp_id, charger["power_kw"], ws, args)
                        )
            await asyncio.sleep(5)
    finally:
        for task in running.values():
            task.cancel()
        await asyncio.gather(*running.values(), return_exceptions=True)


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    env = os.environ.get
    parser = argparse.ArgumentParser(description="Simulated OCPP chargers")
    parser.add_argument("--speed", type=float, default=float(env("SIM_SPEED", "1")))
    parser.add_argument(
        "--walkin-rate",
        type=float,
        default=float(env("SIM_WALKIN_RATE", "0")),
        help="chance per idle charger per 10 s tick of a walk-in",
    )
    parser.add_argument(
        "--fault-rate",
        type=float,
        default=float(env("SIM_FAULT_RATE", "0")),
        help="chance per charger per 10 s tick of a fault",
    )
    parser.add_argument(
        "--seed", type=int, default=int(env("SIM_SEED")) if env("SIM_SEED") else None
    )
    return parser.parse_args(argv)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    logging.getLogger("ocpp").setLevel(logging.WARNING)
    asyncio.run(main(parse_args()))
