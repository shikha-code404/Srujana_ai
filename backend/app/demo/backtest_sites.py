"""Compare 2024 site picks with verified 2025 openings in the same pilot area."""

import argparse
import csv
import json
from collections import Counter
from datetime import date
from pathlib import Path

import h3
from pydantic import BaseModel, Field

from app.import_registrations import read_registrations
from app.services.forecasting import backtest_2025, forecast
from app.services.planner import site_score


class Candidate(BaseModel):
    h3_index: str
    nearby_fast_chargers: int = Field(ge=0)
    traffic_index: float = Field(ge=0, le=1)
    access_index: float = Field(ge=0, le=1)


class Opening(BaseModel):
    station_id: str = Field(min_length=1)
    opened_on: date
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    source: str = Field(min_length=1)


def run(registrations: Path, candidates_path: Path, openings_path: Path, top: int) -> dict:
    history = Counter()
    for row in read_registrations(registrations):
        if row["vehicle_class"] == "4W":
            history[row["month"]] += row["count"]
    actuals = backtest_2025(history)
    train = {month: count for month, count in history.items() if month.year <= 2024}
    last_year = sum(count for month, count in train.items() if month.year == 2024)
    if not actuals or not last_year:
        raise ValueError("The validation requires complete MH12 and MH14 4W rows")
    growth = sum(point.predicted for point in forecast(train, months=12)) / last_year - 1

    with candidates_path.open(encoding="utf-8-sig", newline="") as source:
        candidates = [Candidate.model_validate(row) for row in csv.DictReader(source)]
    with openings_path.open(encoding="utf-8-sig", newline="") as source:
        openings = [Opening.model_validate(row) for row in csv.DictReader(source)]
    indexes = {row.h3_index for row in candidates}
    if not 0 < top <= len(candidates) or len(indexes) != len(candidates):
        raise ValueError(
            "Provide unique candidate cells and choose top K within the candidate count"
        )
    if any(not h3.is_valid_cell(index) for index in indexes):
        raise ValueError("Invalid candidate H3 cell ID")
    resolutions = {h3.get_resolution(index) for index in indexes}
    if len(resolutions) != 1:
        raise ValueError("Candidate cells must all use the same H3 resolution")
    if not openings or any(row.opened_on.year != 2025 for row in openings):
        raise ValueError("Provide at least one opening with a verified 2025 date and source")
    if len({row.station_id for row in openings}) != len(openings):
        raise ValueError("Opening station IDs must be unique")

    scores = {
        row.h3_index: site_score(
            growth, row.nearby_fast_chargers, row.traffic_index, row.access_index
        )
        for row in candidates
    }
    ranked = sorted(indexes, key=lambda index: (-scores[index], index))[:top]
    resolution = resolutions.pop()
    opening_cells = [h3.latlng_to_cell(row.lat, row.lng, resolution) for row in openings]
    hits = sum(index in ranked for index in opening_cells)
    return {
        "registration_scope": "MH12 and MH14 · 4W",
        "training_end_year": 2024,
        "held_out_year": 2025,
        "forecast_mae": actuals[0],
        "seasonal_naive_mae": actuals[1],
        "top_cells": [{"h3_index": index, "score": scores[index]} for index in ranked],
        "verified_openings": len(openings),
        "openings_in_candidate_area": sum(index in indexes for index in opening_cells),
        "openings_in_top_cells": hits,
        "share_in_top_cells_pct": round(100 * hits / len(openings), 1),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("registrations", type=Path)
    parser.add_argument("candidates_2024", type=Path)
    parser.add_argument("openings_2025", type=Path)
    parser.add_argument("--top", type=int, default=5)
    args = parser.parse_args()
    try:
        print(
            json.dumps(
                run(args.registrations, args.candidates_2024, args.openings_2025, args.top),
                indent=2,
            )
        )
    except (OSError, ValueError) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
