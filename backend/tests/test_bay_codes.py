import pytest
from helpers import at, book, charger, station, user
from pydantic import ValidationError

from app.models.enums import ReservationStatus
from app.schemas.booking import CheckIn
from app.services import bay_codes, booking


def _headers(client, email):
    token = client.post("/api/v1/auth/login", json={"email": email, "password": "demo1234"})
    return {"Authorization": f"Bearer {token.json()['access_token']}"}


def test_bay_code_round_trip_and_tampering():
    code = bay_codes.code_for(42)
    assert code.startswith("evconnect:bay:v1:42:")
    assert bay_codes.charger_for(code) == 42
    assert bay_codes.charger_for(f"  {code}\n") == 42  # scanners may add whitespace
    # Changing the charger id or the signature breaks the code.
    assert bay_codes.charger_for(code.replace(":42:", ":43:")) is None
    assert bay_codes.charger_for(code[:-1] + ("0" if code[-1] != "0" else "1")) is None
    assert bay_codes.charger_for("PILOT-3-DC1") is None
    assert bay_codes.charger_for("") is None


def test_check_in_body_needs_exactly_one_proof():
    assert CheckIn(qr_token="abc").bay_code is None
    assert CheckIn(bay_code="evconnect:bay:v1:1:" + "0" * 20).qr_token is None
    with pytest.raises(ValidationError):
        CheckIn()
    with pytest.raises(ValidationError):
        CheckIn(qr_token="abc", bay_code="evconnect:bay:v1:1:" + "0" * 20)


def test_check_in_with_the_booked_bay_code(seeded, clock):
    rahul = user(seeded, "rahul@demo")
    reservation = book(seeded, "Lonavala", at(15, 30)).reservation
    clock.set(15, 20)
    other = next(c for c in station(seeded, "Lonavala").chargers if c.id != reservation.charger_id)

    with pytest.raises(booking.BookingError, match="not an EVConnect charger QR"):
        booking.check_in(seeded, rahul, reservation.id, bay_code="PILOT-3-DC1")
    with pytest.raises(booking.BookingError, match="different charger") as wrong:
        booking.check_in(seeded, rahul, reservation.id, bay_code=bay_codes.code_for(other.id))
    assert wrong.value.status_code == 403

    booking.check_in(
        seeded, rahul, reservation.id, bay_code=bay_codes.code_for(reservation.charger_id)
    )
    assert reservation.status == ReservationStatus.CHECKED_IN


def test_check_in_api_accepts_bay_code_and_keeps_the_button(client, seeded, clock):
    lonavala = station(seeded, "Lonavala").id
    rahul = _headers(client, "rahul@demo")
    body = {"station_id": lonavala, "connector": "CCS2", "slot_start": at(15, 30).isoformat()}
    first = client.post("/api/v1/reservations", json=body, headers=rahul).json()["reservation"]
    clock.set(15, 20)
    url = f"/api/v1/reservations/{first['id']}/check-in"

    assert client.post(url, json={}, headers=rahul).status_code == 422
    bad = client.post(url, json={"bay_code": "evconnect:bay:v1:1:" + "0" * 20}, headers=rahul)
    assert bad.status_code == 422
    scanned = bay_codes.code_for(first["charger_id"])
    done = client.post(url, json={"bay_code": scanned}, headers=rahul)
    assert done.status_code == 200
    assert done.json()["status"] == "checked_in"


def test_operator_bay_codes_are_ownership_checked(client, seeded):
    own = station(seeded, "Lonavala")
    url = f"/api/v1/operator/stations/{own.id}/bay-codes"
    codes = client.get(url, headers=_headers(client, "meera@demo"))
    assert codes.status_code == 200
    listed = {c["charger_id"]: c["qr_text"] for c in codes.json()}
    assert listed == {c.id: bay_codes.code_for(c.id) for c in own.chargers}
    assert charger(seeded, own.chargers[0].code, "Lonavala").id in listed

    other = station(seeded, "Kothrud").id
    forbidden = f"/api/v1/operator/stations/{other}/bay-codes"
    assert client.get(forbidden, headers=_headers(client, "meera@demo")).status_code == 403
    assert client.get(url, headers=_headers(client, "rahul@demo")).status_code == 403
