"""Deterministic sample registrations and candidate cells for the Pune demo."""

from datetime import date

import h3
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models import Cell, EvRegistration
from app.models.enums import VehicleClass

SAMPLE_RTOS = ("SAMPLE-PUNE", "SAMPLE-RAIGAD")
VEHICLE_CLASSES = (VehicleClass.TWO_W, VehicleClass.THREE_W, VehicleClass.FOUR_W)
RESOLUTION = 8


def seed_planner(db: Session) -> None:
    registrations = []
    for index, district in enumerate(("Pune", "Raigad")):
        for vehicle, baseline, growth in zip(
            VEHICLE_CLASSES, (580, 80, 110), (74, 18, 45), strict=True
        ):
            for year in range(2021, 2026):
                for month in range(1, 13):
                    noise = (year * 7 + month * month) % 29 - 14
                    registrations.append(
                        {
                            "state": "Maharashtra",
                            "district": district,
                            "rto_code": SAMPLE_RTOS[index],
                            "month": date(year, month, 1),
                            "vehicle_class": vehicle,
                            "count": (baseline + growth * (year - 2021) + month * 4 + noise)
                            // (index + 1),
                        }
                    )
    db.execute(insert(EvRegistration).values(registrations).on_conflict_do_nothing())

    candidates = [
        ("Talegaon", "Pune", 18.7350, 73.6750, 0.78, 0.65),
        ("Lonavala", "Pune", 18.7546, 73.4062, 0.87, 0.90),
        ("Khandala approach", "Pune", 18.7680, 73.3670, 0.65, 0.60),
        ("Khalapur", "Raigad", 18.8260, 73.2800, 0.72, 0.84),
        ("Panvel", "Raigad", 18.9894, 73.1175, 0.75, 0.76),
    ]
    rows = []
    for label, district, lat, lng, traffic, access in candidates:
        index = h3.latlng_to_cell(lat, lng, RESOLUTION)
        center_lat, center_lng = h3.cell_to_latlng(index)
        rows.append(
            {
                "h3_index": index,
                "resolution": RESOLUTION,
                "centroid": f"SRID=4326;POINT({center_lng} {center_lat})",
                "district": district,
                "label": label,
                "traffic_index": traffic,
                "access_index": access,
            }
        )
    db.execute(insert(Cell).values(rows).on_conflict_do_nothing())
