"""Printed bay QR codes: proof that the driver is at the booked charger.

Each charger's code is an HMAC of its id, so it cannot be guessed from the id and needs no
stored secret per charger. The key is derived from JWT_SECRET with a separate purpose
label; rotating JWT_SECRET therefore invalidates every printed code, which must then be
reprinted.
"""

import hashlib
import hmac
import re

from app.core.config import get_settings

PREFIX = "evconnect:bay:v1"
_PATTERN = re.compile(rf"^{PREFIX}:(\d+):([a-f0-9]{{20}})$")


def _signature(charger_id: int) -> str:
    key = hashlib.sha256(
        b"evconnect bay qr v1|" + get_settings().JWT_SECRET.get_secret_value().encode()
    ).digest()
    return hmac.new(key, f"charger:{charger_id}".encode(), hashlib.sha256).hexdigest()[:20]


def code_for(charger_id: int) -> str:
    """The text encoded in the QR code printed at a charger's bay."""
    return f"{PREFIX}:{charger_id}:{_signature(charger_id)}"


def charger_for(code: str) -> int | None:
    """The charger a scanned code belongs to, or None when it is not a valid bay code."""
    match = _PATTERN.match(code.strip())
    if match is None:
        return None
    charger_id = int(match[1])
    return charger_id if hmac.compare_digest(match[2], _signature(charger_id)) else None
