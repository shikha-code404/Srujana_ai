import sys

from app.core.config import get_settings
from app.db.session import SessionLocal
from app.demo.showcase import seed_inventory
from app.seed.planner import seed_planner
from app.seed.runner import seed


def main() -> None:
    if get_settings().ENV.lower() in {"prod", "production"}:
        sys.exit("Refusing to seed sample users with a public password into production.")
    with SessionLocal.begin() as db:
        created = seed(db)
        seed_planner(db)
        seed_inventory(db)
    print("Sample data ready. Created:", ", ".join(f"{k}={v}" for k, v in created.items()))


if __name__ == "__main__":
    main()
