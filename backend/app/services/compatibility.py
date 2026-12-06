from types import SimpleNamespace

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Charger, DriverVehicle


def active_vehicle(db: Session, user_id: int | None) -> DriverVehicle | None:
    if user_id is None:
        return None
    return db.scalar(
        select(DriverVehicle).where(DriverVehicle.user_id == user_id, DriverVehicle.active)
    )


def matches(charger: Charger, vehicle: DriverVehicle | None) -> bool:
    if vehicle is None:
        return not charger.connector.two_wheeler
    if charger.connector not in vehicle.connectors:
        return False
    if charger.connector.two_wheeler:
        brands = {brand.casefold() for brand in charger.supported_brands}
        models = {model.casefold() for model in charger.supported_models}
        return vehicle.brand.casefold() in brands and (
            not models or vehicle.model.casefold() in models
        )
    return True


def snapshot(vehicle: DriverVehicle | None) -> dict | None:
    if vehicle is None:
        return None
    return {
        key: getattr(vehicle, key)
        for key in (
            "vehicle_class",
            "brand",
            "model",
            "variant",
            "model_year",
            "connectors",
            "battery_kwh",
            "full_range_km",
            "max_ac_kw",
            "max_dc_kw",
            "catalogue_id",
        )
    }


def booked_vehicle(reservation):
    """Legacy bookings have unknown brand support; never use an edited current profile."""
    return SimpleNamespace(**reservation.vehicle_snapshot) if reservation.vehicle_snapshot else None
