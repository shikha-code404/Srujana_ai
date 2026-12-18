"""Export only fictional inventory and published vehicle metadata."""

import json
from pathlib import Path

from app.seed import data


def export():
    dest = Path(__file__).resolve().parents[2] / "frontend/lib/sandbox"
    stations = []
    for operator, group in [
        (data.HIGHWAY_OPERATOR, data.CORRIDOR_STATIONS + data.PILOT_CORRIDOR_STATIONS),
        (data.CITY_OPERATOR, data.CITY_STATIONS + data.PILOT_CITY_STATIONS),
    ]:
        for s in group:
            chargers = [
                dict(
                    code=code,
                    charger_type=t,
                    power_kw=p,
                    connector=c,
                    price_per_kwh=float(data.tariff(s["key"], t, c)),
                )
                for code, t, p, c in s["chargers"]
            ]
            stations.append(dict(s, chargers=chargers, operator_name=operator))
    (dest / "inventory.json").write_text(json.dumps(stations, indent=2) + "\n", "utf8")
    (dest / "catalogue.json").write_bytes(
        Path(__file__).with_name("data").joinpath("vehicle_catalogue.json").read_bytes()
    )


if __name__ == "__main__":
    export()
