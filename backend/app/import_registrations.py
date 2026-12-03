"""Load normalized VAHAN monthly EV counts into the planner's registration history."""

import argparse
import csv
from datetime import date
from pathlib import Path

from sqlalchemy.dialects.postgresql import insert

from app.db.session import SessionLocal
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
                if not (0 < len(state) <= 80 and 0 < len(district) <= 80 and 0 < len(rto) <= 20):
                    raise ValueError("invalid state, district or RTO code")
                if rto.upper().startswith("SAMPLE-") or month.day != 1 or count < 0:
                    raise ValueError(
                        "expected a source RTO code, first-of-month date and count ≥ 0"
                    )
                key = (state, district, rto, month, vehicle)
                if key in keys:
                    raise ValueError("duplicate monthly registration entry")
            except ValueError as error:
                raise ValueError(f"Line {line}: {error}") from error
            keys.add(key)
            records.append(dict(zip(_COLUMNS, (*key, count), strict=True)))
    return records


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv", type=Path)
    args = parser.parse_args()
    try:
        records = read_registrations(args.csv)
    except (OSError, ValueError) as error:
        parser.error(str(error))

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
