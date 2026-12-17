"""Load fictional pilot inventory and update known legacy display names."""

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models import (
    Charger,
    ChargerStatusEvent,
    Operator,
    OperatorStationAssignment,
    OperatorUser,
    Station,
    User,
)
from app.models.enums import ChargerStatus, ChargerType, Connector, Role
from app.seed import data


def seed(db: Session) -> dict[str, int]:
    """Adds missing rows and returns how many of each were created. Does not commit."""
    created = {"operators": 0, "users": 0, "stations": 0, "chargers": 0}
    db.execute(text("SELECT pg_advisory_xact_lock(46420382)"))

    operators: dict[str, Operator] = {}
    for name, contact in data.OPERATORS:
        operator = db.scalar(select(Operator).where(Operator.name == name))
        if operator is None:
            operator = db.scalar(
                select(Operator).where(
                    Operator.name == f"{name} (sample)", Operator.contact_email == contact
                )
            )
            if operator is not None:
                operator.name = name
        if operator is None:
            operator = Operator(name=name, contact_email=contact)
            db.add(operator)
            db.flush()
            created["operators"] += 1
        operators[name] = operator

    users: dict[str, User] = {}
    for name, email, role in data.USERS:
        user = db.scalar(select(User).where(User.email == email))
        if user is None:
            user = User(
                name=name,
                email=email,
                role=Role(role),
                password_hash=hash_password(data.DEMO_PASSWORD),
            )
            db.add(user)
            db.flush()
            created["users"] += 1
        users[email] = user

    for operator_name, email in data.OPERATOR_USERS:
        key = (operators[operator_name].id, users[email].id)
        if db.get(OperatorUser, key) is None:
            db.add(OperatorUser(operator_id=key[0], user_id=key[1]))

    groups = [
        (data.HIGHWAY_OPERATOR, data.CORRIDOR_STATIONS + data.PILOT_CORRIDOR_STATIONS),
        (data.CITY_OPERATOR, data.CITY_STATIONS + data.PILOT_CITY_STATIONS),
    ]
    for operator_name, stations in groups:
        for spec in stations:
            station = db.scalar(select(Station).where(Station.name == spec["name"]))
            if station is None and spec in data.CITY_STATIONS:
                station = db.scalar(
                    select(Station).where(
                        Station.name == f"{spec['name']} (sample)",
                        Station.operator_id == operators[operator_name].id,
                    )
                )
                if station is not None:
                    station.name = spec["name"]
            if station is None:
                station = Station(
                    operator_id=operators[operator_name].id,
                    name=spec["name"],
                    short_name=spec["short_name"],
                    address=spec["address"],
                    location=f"SRID=4326;POINT({spec['lng']} {spec['lat']})",
                    corridor_km=spec["corridor_km"],
                    amenities=list(spec["amenities"]),
                )
                db.add(station)
                db.flush()
                created["stations"] += 1
            for code, charger_type, power_kw, connector in spec["chargers"]:
                ocpp_id = f"SAMPLE-{spec['key']}-{code}"
                if db.scalar(select(Charger.id).where(Charger.ocpp_id == ocpp_id)) is not None:
                    continue
                charger = Charger(
                    station_id=station.id,
                    code=code,
                    charger_type=ChargerType(charger_type),
                    power_kw=power_kw,
                    connector=Connector(connector),
                    price_per_kwh=data.tariff(spec["key"], charger_type, connector),
                    supported_brands=data.LECCS_BRANDS.copy() if connector == "LECCS" else [],
                    ocpp_id=ocpp_id,
                    status=ChargerStatus.AVAILABLE,
                )
                db.add(charger)
                db.flush()
                db.add(ChargerStatusEvent(charger_id=charger.id, status=charger.status))
                created["chargers"] += 1

    for email, short_name in data.OPERATOR_STATIONS:
        user = users[email]
        if user.role != Role.OPERATOR or db.get(OperatorStationAssignment, user.id):
            continue
        station_id = db.scalar(select(Station.id).where(Station.short_name == short_name))
        db.add(OperatorStationAssignment(user_id=user.id, station_id=station_id))
    db.flush()
    return created
