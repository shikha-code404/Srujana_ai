"""Add explicitly simulated two-wheeler inventory to the private Pune pilot."""

from sqlalchemy import select

from app.core.config import get_settings
from app.db.session import SessionLocal
from app.models import Charger, Station


def main():
    if get_settings().ENV not in {"dev", "pilot"}:
        raise SystemExit("Demo inventory requires a private pilot or development environment")
    with SessionLocal.begin() as db:
        station = db.scalar(select(Station).where(Station.short_name == "Pune"))
        if station is None:
            raise SystemExit("Seed the Pune sample stations first")
        code = "DEMO-2W"
        if db.scalar(
            select(Charger.id).where(Charger.station_id == station.id, Charger.code == code)
        ):
            print("Two-wheeler demo inventory already exists")
            return
        db.add(
            Charger(
                station_id=station.id,
                code=code,
                ocpp_id=f"PILOT-{station.id}-{code}",
                charger_type="DC",
                connector="LECCS",
                power_kw=3,
                price_per_kwh=12,
                supported_brands=["Ather", "Hero VIDA"],
                supported_models=[],
                access_notes=(
                    "Simulated LECCS charger for the Pune demo. "
                    "Confirm real network access separately."
                ),
                status="offline",
            )
        )
    print("Added one simulated two-wheeler charger at the Pune sample station")


if __name__ == "__main__":
    main()
