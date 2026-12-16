import argparse
import sys
from datetime import date

from app.core.config import get_settings
from app.db.session import SessionLocal
from app.demo.showcase import seed_inventory
from app.seed.planner import seed_planner
from app.seed.runner import seed
from app.seed.timetable import DEFAULT_END, DEFAULT_START, seed_timetable


def main() -> None:
    parser = argparse.ArgumentParser(description="Load fictional EVConnect pilot data.")
    parser.add_argument("--timetable", action="store_true", help="Also load simulated bookings.")
    parser.add_argument("--start", type=date.fromisoformat, default=DEFAULT_START)
    parser.add_argument("--end", type=date.fromisoformat, default=DEFAULT_END)
    args = parser.parse_args()
    if not 0 <= (args.end - args.start).days < 31:
        parser.error("Choose an inclusive timetable window of 1 to 31 days.")
    if get_settings().ENV.lower() in {"prod", "production"}:
        sys.exit("Refusing to seed sample users with a public password into production.")
    with SessionLocal.begin() as db:
        created = seed(db)
        seed_planner(db)
        seed_inventory(db)
        if args.timetable:
            created.update(seed_timetable(db, args.start, args.end))
    print("Sample data ready. Created:", ", ".join(f"{k}={v}" for k, v in created.items()))


if __name__ == "__main__":
    main()
