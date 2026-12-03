"""Registration coverage for the Pune pilot."""

from datetime import date

REGISTRATION_STATE = "Maharashtra"
REGISTRATION_DISTRICT = "Pune"
REGISTRATION_RTOS = ("MH12", "MH14")
COMBINED_REGISTRATION_RTO = "+".join(REGISTRATION_RTOS)
SAMPLE_RTO = "SAMPLE-PUNE"
BACKTEST_MONTHS = frozenset(
    date(year, month, 1) for year in range(2023, 2026) for month in range(1, 13)
)
