"""Shared, explicit charging assumptions for bookings and road-trip stops."""

from math import ceil

BUFFER_MINUTES = 10
MAX_MINUTES = 480


def effective_power(charger, vehicle) -> float | None:
    if vehicle is None:
        return None
    limit = vehicle.max_ac_kw if charger.charger_type == "AC" else vehicle.max_dc_kw
    return min(charger.power_kw, limit) if limit else None


def estimate(
    charger, vehicle, *, energy_kwh=None, current_soc=None, target_soc=None, duration_minutes=None
) -> dict:
    if current_soc is not None:
        if vehicle is None or not vehicle.battery_kwh:
            raise ValueError("Add battery capacity to your vehicle profile to use a charge target")
        energy_kwh = vehicle.battery_kwh * (target_soc - current_soc) / 100
    rate = effective_power(charger, vehicle)
    charging_minutes = None
    if energy_kwh is not None:
        if rate is None:
            raise ValueError(
                "Confirm your vehicle's charging power limit in My vehicle, or reserve a duration"
            )
        if vehicle and vehicle.battery_kwh and energy_kwh > vehicle.battery_kwh:
            raise ValueError("Requested energy exceeds the vehicle battery capacity")
        charging_minutes = max(1, ceil(energy_kwh / rate * 60 * 1.2))
        duration_minutes = ceil((charging_minutes + BUFFER_MINUTES) / 15) * 15
        if duration_minutes > MAX_MINUTES:
            raise ValueError(
                "Charging needs over eight hours. Choose a smaller target or faster charger"
            )
    duration_minutes = duration_minutes or 30
    return {
        "energy_kwh": round(energy_kwh, 3) if energy_kwh is not None else None,
        "current_soc": current_soc,
        "target_soc": target_soc,
        "effective_power_kw": rate,
        "charging_minutes": charging_minutes,
        "reserved_minutes": duration_minutes,
        "buffer_minutes": BUFFER_MINUTES if energy_kwh is not None else 0,
        "price_per_kwh": float(charger.price_per_kwh),
        "estimated_cost": round(energy_kwh * 1.1 * float(charger.price_per_kwh), 2)
        if energy_kwh is not None
        else None,
        "assumptions": "Charging time allows 20% for taper and losses, "
        "plus 10 minutes to return and unplug. "
        "Cost allows 10% grid energy loss. Final bill uses metered energy at the booked tariff. "
        "A duration-only booking has no energy guarantee.",
    }
