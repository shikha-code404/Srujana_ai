from datetime import date
from typing import Literal

from pydantic import BaseModel, Field, HttpUrl, field_validator


class NearbyPlace(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    category: Literal["food", "cafe", "park", "shopping", "other"]
    walk_minutes: int = Field(ge=0, le=30)
    visit_minutes: int = Field(ge=5, le=120)
    description: str = Field(max_length=250)
    hours_note: str = Field(default="Opening hours unverified", max_length=150)
    source: str = Field(min_length=1, max_length=300)
    checked_on: date

    @field_validator("checked_on")
    @classmethod
    def valid_date(cls, value):
        if value > date.today():
            raise ValueError("Verification date cannot be in the future")
        return value


class NearbyInput(BaseModel):
    places: list[NearbyPlace] = Field(max_length=8)


class MappedPlace(BaseModel):
    name: str
    category: Literal["food", "cafe", "park", "shopping"]
    distance_m: int
    source_url: HttpUrl
