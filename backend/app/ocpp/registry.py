"""Chargers currently connected over OCPP (in memory: run a single backend process)."""

import asyncio
import logging
import threading

from ocpp.v16 import call

log = logging.getLogger(__name__)


class Registry:
    def __init__(self) -> None:
        self._connections: dict[str, tuple[object, asyncio.AbstractEventLoop]] = {}
        self._lock = threading.Lock()

    def add(self, ocpp_id: str, charge_point) -> None:
        with self._lock:
            self._connections[ocpp_id] = (charge_point, asyncio.get_running_loop())

    def remove(self, ocpp_id: str, charge_point) -> bool:
        """False if a newer connection has already replaced this one."""
        with self._lock:
            current = self._connections.get(ocpp_id)
            if current is None or current[0] is not charge_point:
                return False
            del self._connections[ocpp_id]
            return True

    def is_connected(self, ocpp_id: str) -> bool:
        with self._lock:
            return ocpp_id in self._connections

    def remote_start(self, ocpp_id: str, id_tag: str) -> None:
        self._send(ocpp_id, call.RemoteStartTransaction(id_tag=id_tag, connector_id=1))

    def remote_stop(self, ocpp_id: str, transaction_id: int) -> None:
        self._send(ocpp_id, call.RemoteStopTransaction(transaction_id=transaction_id))

    def _send(self, ocpp_id: str, payload) -> None:
        """Fire and forget; safe to call from any thread."""
        name = type(payload).__name__
        with self._lock:
            connection = self._connections.get(ocpp_id)
        if connection is None:
            log.warning("charger %s is not connected; %s not sent", ocpp_id, name)
            return
        charge_point, loop = connection

        def report(future) -> None:
            if future.cancelled() or future.exception():
                log.warning("%s to %s failed", name, ocpp_id)
            else:
                result = future.result()
                log.info("%s to %s: %s", name, ocpp_id, getattr(result, "status", result))

        asyncio.run_coroutine_threadsafe(charge_point.call(payload), loop).add_done_callback(report)


registry = Registry()
