from datetime import date

import h3
import pytest

from app.core.pilot import BACKTEST_MONTHS
from app.demo.backtest_sites import run
from app.import_registrations import read_registrations


def _registrations(path, offices=("MH12", "MH14"), missing=None):
    rows = ["state,district,rto_code,month,vehicle_class,count"]
    for office in offices:
        for month in sorted(BACKTEST_MONTHS):
            if (office, month) != missing:
                count = 10 + (month.year - 2021) * 5
                rows.append(f"Maharashtra,Pune,{office},{month},4W,{count}")
    path.write_text("\n".join(rows), encoding="utf-8")


def test_registration_import_keeps_only_mh12_and_mh14(tmp_path):
    path = tmp_path / "registrations.csv"
    _registrations(path, ("MH-12", "MH14"))
    registrations = read_registrations(path)
    assert len(registrations) == 120
    assert {row["rto_code"] for row in registrations} == {"MH12", "MH14"}
    _registrations(path, ("MH12", "MH14", "MH42"))
    with pytest.raises(ValueError, match="MH12 or MH14"):
        read_registrations(path)


def test_registration_import_rejects_an_incomplete_office(tmp_path):
    path = tmp_path / "registrations.csv"
    _registrations(path, missing=("MH14", date(2025, 12, 1)))
    with pytest.raises(ValueError, match="MH14 4W is missing 1 months"):
        read_registrations(path)


def test_2025_backtest_counts_only_openings_inside_ranked_cells(tmp_path):
    registrations = tmp_path / "registrations.csv"
    candidates = tmp_path / "candidates.csv"
    openings = tmp_path / "openings.csv"
    _registrations(registrations)
    first = h3.latlng_to_cell(18.7350, 73.6750, 8)
    second = h3.latlng_to_cell(18.7546, 73.4062, 8)
    candidates.write_text(
        "h3_index,nearby_fast_chargers,traffic_index,access_index\n"
        f"{first},0,0.9,0.9\n{second},2,0.1,0.1\n",
        encoding="utf-8",
    )
    openings.write_text(
        "station_id,opened_on,lat,lng,source\n"
        "A,2025-03-10,18.7350,73.6750,test fixture\n"
        "B,2025-04-10,18.7546,73.4062,test fixture\n",
        encoding="utf-8",
    )
    result = run(registrations, candidates, openings, top=1)
    assert result["forecast_mae"] == 0
    assert result["seasonal_naive_mae"] == 10
    assert result["top_cells"][0]["h3_index"] == first
    assert result["openings_in_top_cells"] == 1
    assert result["share_in_top_cells_pct"] == 50
