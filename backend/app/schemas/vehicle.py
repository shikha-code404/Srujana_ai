from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.core import clock
from app.models.enums import Connector


class VehicleInput(BaseModel):
    catalogue_id: str | None = Field(default=None, max_length=80)
    vehicle_class: Literal["2W", "4W"]
    brand: str = Field(min_length=1, max_length=80)
    model: str = Field(min_length=1, max_length=80)
    variant: str = Field(default="", max_length=80)
    model_year: int = Field(ge=1990)
    connectors: list[Connector] = Field(min_length=1, max_length=6)
    full_range_km: float = Field(gt=0, le=1500, allow_inf_nan=False)
    battery_kwh: float | None = Field(default=None, gt=0, le=300, allow_inf_nan=False)
    odometer_km: float | None = Field(default=None, ge=0, le=2000000, allow_inf_nan=False)
    battery_health_pct: float | None = Field(default=None, gt=0, le=100, allow_inf_nan=False)
    health_measured_on: date | None = None
    max_ac_kw: float | None = Field(default=None, gt=0, le=100, allow_inf_nan=False)
    max_dc_kw: float | None = Field(default=None, gt=0, le=1000, allow_inf_nan=False)

    @field_validator("brand", "model", "variant", mode="before")
    @classmethod
    def trim(cls, value):
        return value.strip() if isinstance(value, str) else value

    @model_validator(mode="after")
    def consistent(self):
        if self.catalogue_id:
            from app.services.vehicle_catalogue import catalogue

            entry = next((v for v in catalogue().vehicles if v.id == self.catalogue_id), None)
            if entry is None or (entry.brand, entry.model, entry.variant, entry.vehicle_class) != (
                self.brand,
                self.model,
                self.variant,
                self.vehicle_class,
            ):
                raise ValueError(
                    "Catalogue reference must match this brand, model, variant and class"
                )
        today = clock.real_now().date()
        if self.model_year > today.year:
            raise ValueError("Manufacture year cannot be in the future")
        if self.health_measured_on and self.health_measured_on > today:
            raise ValueError("Battery health measurement cannot be in the future")
        if (self.battery_health_pct is None) != (self.health_measured_on is None):
            raise ValueError("Provide both battery health and its measurement date")
        if len(set(self.connectors)) != len(self.connectors):
            raise ValueError("Select each connector once")
        if any(c.two_wheeler != (self.vehicle_class == "2W") for c in self.connectors):
            raise ValueError("Choose connectors for the selected vehicle class")
        return self


class VehicleOut(VehicleInput):
    model_config = ConfigDict(from_attributes=True)
    id: int
    active: bool
