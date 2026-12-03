"""Load normalized VAHAN monthly EV counts into the planner's registration history."""

import argparse
import csv
from datetime import date
from pathlib import Path

from sqlalchemy.dialects.postgresql import insert

from app.core.pilot import (
    BACKTEST_MONTHS,
    COMBINED_REGISTRATION_RTO,
    REGISTRATION_DISTRICT,
    REGISTRATION_RTOS,
    REGISTRATION_STATE,
)
from app.models import EvRegistration
from app.models.enums import VehicleClass

_COLUMNS = ("state", "district", "rto_code", "month", "vehicle_class", "count")


def read_registrations(path: Path) -> list[dict]:
    records = []
    keys = set()
    with path.open(encoding="utf-8-sig", newline="") as source:
        reader = csv.DictReader(source)
        if not set(_COLUMNS).issubset(reader.fieldnames or []):
            raise ValueError(f"Expected CSV columns: {', '.join(_COLUMNS)}")
        for line, row in enumerate(reader, start=2):
            try:
                state, district, rto, month, vehicle, count = (
                    (row[name] or "").strip() for name in _COLUMNS
                )
                month = date.fromisoformat(month)
                vehicle = VehicleClass(vehicle)
                count = int(count)
                rto = rto.upper().replace("-", "").replace(" ", "")
                if (state, district) != (
                    REGISTRATION_STATE,
                    REGISTRATION_DISTRICT,
                ) or rto not in (*REGISTRATION_RTOS, COMBINED_REGISTRATION_RTO):
                    raise ValueError("expected Maharashtra, Pune and RTO MH12 or MH14 or MH12+MH14")
                if (
                    month.day != 1
                    or not 0 <= count <= 2_147_483_647
                    or vehicle == VehicleClass.OTHER
                ):
                    raise ValueError(
                        "expected a first-of-month date, 2W/3W/4W and a nonnegative count"
                    )
                key = (state, district, rto, month, vehicle)
                if key in keys:
                    raise ValueError("duplicate monthly registration entry")
            except ValueError as error:
                raise ValueError(f"Line {line}: {error}") from error
            keys.add(key)
            records.append(dict(zip(_COLUMNS, (*key, count), strict=True)))
    if not records:
        raise ValueError("The CSV has no monthly counts")
    for vehicle in sorted({row["vehicle_class"] for row in records}):
        months_by_rto: dict[str, set[date]] = {}
        for row in records:
            if row["vehicle_class"] == vehicle:
                months_by_rto.setdefault(row["rto_code"], set()).add(row["month"])
        required_rtos = REGISTRATION_RTOS
        if COMBINED_REGISTRATION_RTO in months_by_rto:
            if len(months_by_rto) > 1:
                raise ValueError(f"{vehicle} mixes combined and individual RTO counts")
            required_rtos = (COMBINED_REGISTRATION_RTO,)
        for rto in required_rtos:
            missing = BACKTEST_MONTHS - months_by_rto.get(rto, set())
            if missing:
                raise ValueError(
                    f"{rto} {vehicle} is missing {len(missing)} of the required monthly counts "
                    f"for 2023–2025, starting {min(missing):%Y-%m}"
                )
    return records


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv", type=Path)
    parser.add_argument(
        "--check", action="store_true", help="validate coverage without writing to PostgreSQL"
    )
    args = parser.parse_args()
    try:
        records = read_registrations(args.csv)
    except (OSError, ValueError) as error:
        parser.error(str(error))

    if args.check:
        print(f"Validated {len(records)} monthly registration rows for MH12 and MH14.")
        return

    from app.db.session import SessionLocal

    batch_size = 1000
    with SessionLocal.begin() as db:
        for offset in range(0, len(records), batch_size):
            statement = insert(EvRegistration).values(records[offset : offset + batch_size])
            db.execute(
                statement.on_conflict_do_update(
                    index_elements=_COLUMNS[:-1], set_={"count": statement.excluded.count}
                )
            )
    print(f"Imported {len(records)} monthly registration rows.")


if __name__ == "__main__":
    main()
