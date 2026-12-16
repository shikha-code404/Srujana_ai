from decimal import Decimal
from types import SimpleNamespace

import pytest
from helpers import at, charger, station, user
from test_vehicle_profiles import VEHICLE, headers

from app.models import Charger, DriverVehicle
from app.models.enums import ChargerStatus, Connector
from app.services import availability, booking, faults, sessions, walkin
from app.services.charging import estimate
from app.services.mapped_amenities import mapped_amenities
from app.services.route_planning import choose_journey, corridor_candidates
from app.services.trip_estimates import Schedule
from app.services.vehicle_catalogue import catalogue


def profile(db, **overrides):
    vehicle = DriverVehicle(
        user_id=user(db, "rahul@demo").id,
        active=True,
        **{**VEHICLE, "battery_kwh": 17.3, "max_ac_kw": 3.3, **overrides},
    )
    db.add(vehicle)
    db.flush()
    return vehicle


def test_quote_reserves_real_duration_and_exclusion_covers_it(client, seeded, clock):
    profile(seeded)
    bearer = headers(client)
    pune = station(seeded, "Pune")
    body = {
        "station_id": pune.id,
        "connector": "Type 2",
        "slot_start": at(15).isoformat(),
        "current_soc": 30,
        "target_soc": 60,
    }
    quotes = client.post("/api/v1/reservations/quote", headers=bearer, json=body)
    assert quotes.status_code == 200
    quote = quotes.json()[0]
    assert quote["plan"]["energy_kwh"] == 5.19
    assert quote["plan"]["charging_minutes"] == 114
    assert quote["plan"]["reserved_minutes"] == 135
    assert quote["plan"]["estimated_cost"] > 0
    assert quote["deposit_amount"] == 100
    response = client.post(
        "/api/v1/reservations", headers=bearer, json={**body, "charger_id": quote["charger_id"]}
    )
    assert response.status_code == 201
    booked = response.json()
    assert booked["reservation"]["charging_plan"] == quote["plan"]
    assert booked["reservation"]["vehicle_snapshot"]["model"] == "Comet EV"
    bay = seeded.get(Charger, quote["charger_id"])
    assert not availability.is_free_for_slot(seeded, bay, at(16), at(16, 30))
    assert availability.is_free_for_slot(seeded, bay, at(17, 15), at(17, 45))


@pytest.mark.parametrize(
    "extra",
    [
        {"current_soc": 60, "target_soc": 30},
        {"current_soc": 30},
        {"energy_kwh": 3, "duration_minutes": 30},
        {"duration_minutes": 31},
        {"energy_kwh": "NaN"},
    ],
)
def test_invalid_targets_are_rejected(client, clock, extra):
    # Textual NaN is parseable JSON and must still fail finite-number validation.
    import json

    body = {"station_id": 1, "connector": "Type 2", "slot_start": at(15).isoformat(), **extra}
    assert (
        client.post(
            "/api/v1/reservations/quote", headers=headers(client), content=json.dumps(body)
        ).status_code
        == 422
    )


def test_energy_quote_requires_confirmed_vehicle_limits(seeded):
    vehicle = profile(seeded, max_ac_kw=None)
    with pytest.raises(ValueError, match="charging power"):
        estimate(charger(seeded, "P2", "Pune"), vehicle, energy_kwh=2)
    assert (
        estimate(charger(seeded, "P2", "Pune"), vehicle, duration_minutes=90)["reserved_minutes"]
        == 90
    )


def test_booking_rechecks_operator_specifications_after_locking(seeded, clock, monkeypatch):
    profile(seeded)
    original_lock = availability.lock_charger

    def edited_before_lock(db, charger_id):
        bay = original_lock(db, charger_id)
        bay.power_kw = 1.65
        return bay

    monkeypatch.setattr(availability, "lock_charger", edited_before_lock)
    result = booking.create(
        seeded,
        user(seeded, "rahul@demo"),
        station(seeded, "Pune").id,
        Connector.TYPE2,
        at(15),
        energy_kwh=3.3,
    ).reservation
    assert result.charging_plan["effective_power_kw"] == 1.65
    assert result.charging_plan["reserved_minutes"] == 165
    assert result.slot.upper == at(17, 45)


def test_fault_uses_snapshot_after_profile_edit_and_preserves_tariff(seeded, clock):
    vehicle = profile(
        seeded,
        vehicle_class="2W",
        brand="Ather",
        model="450X",
        connectors=["LECCS"],
        battery_kwh=3.5,
        max_dc_kw=3,
    )
    bays = [charger(seeded, name, "Khalapur") for name in ("K1", "K2")]
    for bay in bays:
        bay.connector = Connector.LECCS
        bay.supported_brands = ["Ather"]
        bay.supported_models = ["450X"]
        bay.power_kw = 3
    original = bays[0].price_per_kwh
    reserved = booking.create(
        seeded,
        user(seeded, "rahul@demo"),
        bays[0].station_id,
        Connector.LECCS,
        at(15),
        energy_kwh=1,
    ).reservation
    vehicle.brand, vehicle.model = "Other", "Different"
    bays[1].price_per_kwh = Decimal("99")
    result = faults.report_fault(seeded, reserved.charger_id)
    assert result.moved == [reserved]
    assert reserved.vehicle_snapshot["brand"] == "Ather"
    assert reserved.charging_plan["price_per_kwh"] == float(original)
    clock.set(15)
    booking.check_in(seeded, user(seeded, "rahul@demo"), reserved.id, reserved.qr_token)
    active = availability.open_session(seeded, reserved.charger_id)
    sessions.set_energy(bays[1], active, 1)
    assert active.revenue == original


def test_fault_never_moves_to_an_incompatible_model_or_too_slow_charger(seeded, clock):
    profile(
        seeded,
        vehicle_class="2W",
        brand="Ather",
        model="450X",
        connectors=["LECCS"],
        battery_kwh=3.5,
        max_dc_kw=3,
    )
    first, spare = (charger(seeded, code, "Khalapur") for code in ("K1", "K2"))
    for bay in (first, spare):
        bay.connector, bay.power_kw = Connector.LECCS, 3
        bay.supported_brands, bay.supported_models = ["Ather"], ["450X"]
    reserved = booking.create(
        seeded,
        user(seeded, "rahul@demo"),
        first.station_id,
        Connector.LECCS,
        at(15),
        charger_id=first.id,
        energy_kwh=2,
    ).reservation
    spare.supported_models = ["Rizta"]
    assert not faults._move(seeded, first, reserved)
    spare.supported_models, spare.power_kw = ["450X"], 0.5
    assert not faults._move(seeded, first, reserved)
    assert faults.report_fault(seeded, first.id).cancelled == [reserved]


def test_finished_bay_blocks_booking_walkin_and_reminds_driver(client, seeded, clock):
    reserved = booking.create(
        seeded, user(seeded, "rahul@demo"), station(seeded, "Lonavala").id, Connector.CCS2, at(15)
    ).reservation
    clock.set(15)
    booking.check_in(seeded, user(seeded, "rahul@demo"), reserved.id, reserved.qr_token)
    bay = seeded.get(Charger, reserved.charger_id)
    active = availability.open_session(seeded, bay.id)
    with pytest.raises(ValueError, match="still active"):
        sessions.release_bay(seeded, bay)
    sessions.close(seeded, active, at(15, 20), 5)
    assert bay.status == ChargerStatus.OCCUPIED
    assert not availability.is_free_for_slot(seeded, bay, at(15, 30), at(16))
    assert "occupies" in walkin.rejection_reason(seeded, bay, at(16))
    from app.services.dashboard import build

    clock.set(15, 25)
    board = next(c for c in build(seeded, station(seeded, "Lonavala")).chargers if c.id == bay.id)
    assert board.charging_finished and board.bay_release_required and board.overstay_minutes == 0
    clock.set(15, 35)
    board = next(c for c in build(seeded, station(seeded, "Lonavala")).chargers if c.id == bay.id)
    assert board.overstay_minutes == 5
    response = client.get("/api/v1/reservations/me", headers=headers(client)).json()[0]
    assert response["bay_occupied"] and "unplug" in response["reminder"]
    url = f"/api/v1/operator/chargers/{bay.id}/release-bay"
    assert (
        client.post(url, headers=headers(client), json={"bay_confirmed_clear": True}).status_code
        == 403
    )
    operator = headers(client, "meera@demo")
    assert (
        client.post(url, headers=operator, json={"bay_confirmed_clear": False}).status_code == 422
    )
    assert client.post(url, headers=operator, json={"bay_confirmed_clear": True}).status_code == 200
    assert bay.bay_occupied_since is None
    assert availability.is_free_for_slot(seeded, bay, at(15, 30), at(16))


def test_catalogue_exposes_exact_variants_and_sources_without_filling_real_range(client):
    data = client.get("/api/v1/auth/vehicle-catalogue").json()
    expected = {v.id: v.model_dump(mode="json") for v in catalogue().vehicles}
    demo_editions = {"ather-450x-35-current", "tata-nexon-45", "mg-comet-33", "mg-comet-74"}
    assert demo_editions <= expected.keys()
    assert len(data["vehicles"]) == len(expected)
    assert {v["id"]: v for v in data["vehicles"]} == expected
    assert {v["vehicle_class"] for v in data["vehicles"]} == {"2W", "4W"}
    for vehicle in data["vehicles"]:
        assert vehicle["battery_kwh"] is None or vehicle["battery_kwh"] > 0
        assert vehicle["source_ids"] and set(vehicle["source_ids"]) <= data["sources"].keys()
        assert "full_range_km" not in vehicle
    assert expected["citroen-e-c3x"]["battery_kwh"] is None
    assert expected["citroen-e-c3x"]["connectors"] == []
    assert {v["max_ac_kw"] for v in data["vehicles"] if v["model"] == "Comet EV"} == {3.3, 7.4}
    assert all(expected[key].get("max_dc_kw") is None for key in demo_editions)


def test_alternatives_for_full_window_never_create_a_payment(client, seeded, clock, published):
    from helpers import book
    from sqlalchemy import func, select

    from app.models import Payment

    book(seeded, "Lonavala", at(15, 30))
    book(seeded, "Lonavala", at(15, 30), "imran@demo")
    url = "/api/v1/reservations"
    body = {
        "station_id": station(seeded, "Lonavala").id,
        "connector": "CCS2",
        "slot_start": at(15, 30).isoformat(),
    }
    bearer = headers(client, "sneha@demo")
    quotes = client.post(f"{url}/quote", headers=bearer, json=body).json()
    assert all(not q["available"] and q["deposit_amount"] is None for q in quotes)
    first = client.post(f"{url}/alternatives", headers=bearer, json=body).json()
    again = client.post(f"{url}/alternatives", headers=bearer, json=body).json()
    assert first["alternative"]["station_name"] == "Khalapur rest stop"
    assert first["unmet_request_id"] == again["unmet_request_id"]
    assert first["reservation"] is None
    assert seeded.scalar(select(func.count()).select_from(Payment)) == 2
    notices = [event for event in published if event["type"] == "unmet_request"]
    assert len(notices) == 1
    assert "suggested_station_id" not in notices[0] and "slot_start" not in notices[0]


def test_public_amenities_are_tied_to_the_snapshot_location():
    places, checked_on = mapped_amenities("Shivajinagar, Pune", 18.5308, 73.8475)
    assert checked_on and places
    assert all(place["source_url"].startswith("https://www.openstreetmap.org/") for place in places)
    assert mapped_amenities("Shivajinagar, Pune", 18.8, 73.9) == ([], None)


def test_route_search_finds_two_stops_and_accounts_for_every_leg():
    vehicle = SimpleNamespace(
        vehicle_class="4W", connectors=["CCS2"], battery_kwh=20, max_dc_kw=20, max_ac_kw=None
    )
    nodes, schedules = [], {}
    for index in (1, 2):
        bay = SimpleNamespace(
            id=index,
            connector=Connector.CCS2,
            charger_type="DC",
            power_kw=50,
            price_per_kwh=Decimal("10"),
            status="available",
        )
        nodes.append((SimpleNamespace(id=index, name=f"Stop {index}", chargers=[bay]), 0, index))
        schedules[index] = Schedule([])
    # 180 km journey. Starting range 45 km; each full battery has 85 usable km.
    # Origin->A 40, A->B 80, B->destination 60. Both stops are required.
    positions = [0, 40, 120, 180]
    matrix = [[abs(a - b) for b in positions] for a in positions]
    body = SimpleNamespace(battery_percent=60, full_range_km=100, average_speed_kmh=35)
    result = choose_journey(body, vehicle, nodes, matrix, schedules, 180, at(14))
    assert result["journey_feasible"]
    assert [s["station_id"] for s in result["stops"]] == [1, 2]
    assert all(s["arrival_soc"] >= 15 for s in result["stops"])
    assert result["destination_soc"] >= 15
    assert result["planned_road_distance_km"] == 180
    assert result["total_journey_minutes"] > round(180 / 35 * 60)
    schedules[2].known = False
    assert not choose_journey(body, vehicle, nodes, matrix, schedules, 180, at(14))[
        "journey_feasible"
    ]


def test_corridor_prefilter_covers_far_end_and_ignores_off_route(seeded):
    # Geometry spans the full Pune-Panvel route, so far stations survive selection.
    rows = [
        (station(seeded, name), lat, lng)
        for name, lat, lng in [
            ("Pune", 18.52, 73.85),
            ("Lonavala", 18.75, 73.40),
            ("Panvel", 18.98, 73.12),
        ]
    ]
    result = corridor_candidates(rows, [[73.85, 18.52], [73.40, 18.75], [73.12, 18.98]], None)
    assert [s.short_name for s, _, _ in result] == ["Pune", "Lonavala", "Panvel"]


def test_ocpp_available_cannot_release_an_active_transaction(seeded, clock, monkeypatch):
    import asyncio

    from app.ocpp import central

    bay = charger(seeded, "L1", "Lonavala")

    async def in_db(ocpp_id, action):
        return action(seeded, bay)

    monkeypatch.setattr(central, "_in_db", in_db)
    cp = central.CentralChargePoint(bay.ocpp_id, None)
    active = sessions.start(seeded, bay, expected_end=at(15))
    asyncio.run(cp.on_status(status="Available"))
    assert bay.bay_occupied_since is not None
    assert bay.status == ChargerStatus.CHARGING
    sessions.close(seeded, active, at(14, 30), 2)
    asyncio.run(cp.on_status(status="Finishing"))
    assert bay.status == ChargerStatus.OCCUPIED
    asyncio.run(cp.on_status(status="Available"))
    assert bay.bay_occupied_since is None and bay.status == ChargerStatus.AVAILABLE


def test_preparing_bay_is_occupied_without_claiming_charging_finished(seeded, clock, monkeypatch):
    import asyncio

    from app.ocpp import central
    from app.services.dashboard import build

    bay = charger(seeded, "L1", "Lonavala")

    async def in_db(ocpp_id, action):
        return action(seeded, bay)

    monkeypatch.setattr(central, "_in_db", in_db)
    cp = central.CentralChargePoint(bay.ocpp_id, None)
    asyncio.run(cp.on_status(status="Preparing"))
    assert bay.status == ChargerStatus.OCCUPIED
    board = next(c for c in build(seeded, station(seeded, "Lonavala")).chargers if c.id == bay.id)
    assert board.bay_release_required and not board.charging_finished
    assert not availability.is_free_for_slot(seeded, bay, at(15), at(15, 30))
