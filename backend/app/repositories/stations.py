from dataclasses import dataclass

from geoalchemy2 import Geography
from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session, selectinload

from app.models import Charger, Operator, Station
from app.models.enums import ChargerStatus, Connector


@dataclass
class StationRow:
    station: Station
    lat: float
    lng: float
    distance_m: float | None
    charger_count: int
    free_charger_count: int
    operator_name: str


def _geography(expr):
    # Same expression as the ix_stations_location_geog index, so the index can be used.
    return func.geography(expr, type_=Geography)


def _charger_counts(connector: Connector | None, min_power_kw: float | None):
    stmt = select(
        Charger.station_id,
        func.count().label("total"),
        func.count().filter(Charger.status == ChargerStatus.AVAILABLE).label("free"),
    ).group_by(Charger.station_id)
    if connector is not None:
        stmt = stmt.where(Charger.connector == connector)
    if min_power_kw is not None:
        stmt = stmt.where(Charger.power_kw >= min_power_kw)
    return stmt.subquery()


def _coords() -> tuple:
    return (
        func.ST_Y(Station.location).label("lat"),
        func.ST_X(Station.location).label("lng"),
    )


def list_stations(
    db: Session,
    *,
    near: tuple[float, float] | None = None,
    radius_km: float | None = None,
    connector: Connector | None = None,
    min_power_kw: float | None = None,
    corridor_only: bool = False,
) -> list[StationRow]:
    """Active stations.

    With a charger filter, both counts cover only matching chargers.
    Ordering: corridor km, else distance, else name.
    """
    counts = _charger_counts(connector, min_power_kw)
    columns = [
        Station,
        *_coords(),
        func.coalesce(counts.c.total, 0),
        func.coalesce(counts.c.free, 0),
        Operator.name.label("operator_name"),
    ]
    point = distance = None
    if near is not None:
        lat, lng = near
        point = _geography(func.ST_SetSRID(func.ST_MakePoint(lng, lat), 4326))
        distance = func.ST_Distance(_geography(Station.location), point)
        columns.append(distance.label("distance_m"))

    stmt: Select = (
        select(*columns)
        .join(Operator, Operator.id == Station.operator_id)
        .where(Station.is_active)
        .options(selectinload(Station.chargers))
    )
    if connector is None and min_power_kw is None:
        stmt = stmt.outerjoin(counts, counts.c.station_id == Station.id)
    else:
        stmt = stmt.join(counts, counts.c.station_id == Station.id)
    if point is not None and radius_km is not None:
        stmt = stmt.where(func.ST_DWithin(_geography(Station.location), point, radius_km * 1000))
    if corridor_only:
        stmt = stmt.where(Station.corridor_km.is_not(None)).order_by(Station.corridor_km)
    elif distance is not None:
        stmt = stmt.order_by(distance, Station.id)
    else:
        stmt = stmt.order_by(Station.name)

    return [
        StationRow(
            station=row[0],
            lat=row[1],
            lng=row[2],
            charger_count=row[3],
            free_charger_count=row[4],
            distance_m=row.distance_m if distance is not None else None,
            operator_name=row.operator_name,
        )
        for row in db.execute(stmt)
    ]


def get_station(db: Session, station_id: int) -> StationRow | None:
    stmt = (
        select(Station, *_coords(), Operator.name.label("operator_name"))
        .join(Operator, Operator.id == Station.operator_id)
        .where(Station.id == station_id, Station.is_active)
        .options(selectinload(Station.chargers))
    )
    row = db.execute(stmt).first()
    if row is None:
        return None
    station = row[0]
    free = sum(c.status == ChargerStatus.AVAILABLE for c in station.chargers)
    return StationRow(station, row[1], row[2], None, len(station.chargers), free, row.operator_name)
