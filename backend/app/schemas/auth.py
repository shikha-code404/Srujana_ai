from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import Role
from app.schemas.vehicle import VehicleInput


class LoginRequest(BaseModel):
    # Plain strings: the demo logins (rahul@demo) are not valid public email addresses.
    email: str = Field(min_length=3, max_length=254)
    # bcrypt only reads the first 72 bytes.
    password: str = Field(min_length=1, max_length=72)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: str
    role: Role


class RegisterRequest(LoginRequest):
    name: str = Field(min_length=1, max_length=120)
    password: str = Field(min_length=10, max_length=72)
    vehicle: VehicleInput
