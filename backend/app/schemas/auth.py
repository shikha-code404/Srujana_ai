from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.models.enums import Role
from app.schemas.vehicle import VehicleInput


class LoginRequest(BaseModel):
    # Plain strings: the demo logins (rahul@demo) are not valid public email addresses.
    email: str | None = Field(default=None, min_length=3, max_length=254)
    username: str | None = Field(default=None, pattern=r"^[a-z0-9][a-z0-9._-]{2,31}$")
    # bcrypt only reads the first 72 bytes.
    password: str = Field(min_length=1, max_length=72)

    @field_validator("email", "username", mode="before")
    @classmethod
    def normalize(cls, value):
        return value.strip().lower() if isinstance(value, str) else value

    @model_validator(mode="after")
    def one_login(self):
        if (self.email is None) == (self.username is None):
            raise ValueError("Provide either a username or an email address")
        return self


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: str | None
    username: str | None
    needs_vehicle: bool
    role: Role


class RegisterRequest(LoginRequest):
    name: str = Field(min_length=1, max_length=120)
    password: str = Field(min_length=10, max_length=72)
    vehicle: VehicleInput | None = None
