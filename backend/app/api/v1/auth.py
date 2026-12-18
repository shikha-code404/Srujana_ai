import re
from functools import lru_cache

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.api.deps import CurrentUser, DbSession
from app.core.config import get_settings
from app.core.security import create_access_token, hash_password, verify_password
from app.models import DriverVehicle, User
from app.models.enums import Role
from app.repositories import users as users_repo
from app.schemas.auth import LoginRequest, RegisterRequest, TokenResponse, UserOut
from app.schemas.vehicle import VehicleInput, VehicleOut
from app.services.compatibility import active_vehicle
from app.services.vehicle_catalogue import VehicleCatalogue, catalogue

router = APIRouter()


@router.get("/stream-ticket")
def stream_ticket(user: CurrentUser) -> dict[str, str]:
    from datetime import timedelta

    import jwt

    from app.core.clock import real_now

    return {
        "ticket": jwt.encode(
            {"aud": "live", "sub": str(user.id), "exp": real_now() + timedelta(seconds=45)},
            get_settings().JWT_SECRET.get_secret_value(),
            algorithm="HS256",
        )
    }


@router.get("/vehicle-catalogue", response_model=VehicleCatalogue)
def vehicle_catalogue():
    return catalogue()


@lru_cache
def _dummy_hash() -> str:
    return hash_password("no-such-user")


@router.post("/login", response_model=TokenResponse)
def login(body: LoginRequest, db: DbSession) -> TokenResponse:
    user = users_repo.get_by_login(db, email=body.email, username=body.username)
    # Verify even for unknown logins, so response time does not reveal who has an account.
    valid = verify_password(body.password, user.password_hash if user else _dummy_hash())
    if get_settings().EXHIBITION_MODE:
        from app.exhibition import TEAM, legacy

        if user is not None and user.email in TEAM:
            valid = valid and not legacy(user)
    if user is None or not valid:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Incorrect username, email or password")
    return TokenResponse(
        access_token=create_access_token(user.id, user.role.value, user.password_hash),
        expires_in=get_settings().JWT_EXPIRE_MINUTES * 60,
    )


@router.get("/me", response_model=UserOut)
def me(user: CurrentUser) -> UserOut:
    return UserOut.model_validate(user)


@router.post("/register", response_model=TokenResponse, status_code=201)
def register(body: RegisterRequest, db: DbSession) -> TokenResponse:
    settings = get_settings()
    # Earlier exhibition deployments set the normal registration switch to false.
    if not settings.EXHIBITION_MODE and not settings.PUBLIC_REGISTRATION_ENABLED:
        raise HTTPException(403, "Public registration is closed.")
    from app.exhibition import TEAM

    if body.email in TEAM:
        raise HTTPException(409, "This email is reserved.")
    if not body.name.strip():
        raise HTTPException(422, "Enter your name")
    if body.email and not re.fullmatch(r"[^@\s]+@[^@\s.]+(?:\.[^@\s.]+)+", body.email):
        raise HTTPException(422, "Enter a valid email address")
    if len(body.password.encode("utf-8")) > 72:
        raise HTTPException(422, "Password must fit within 72 UTF-8 bytes")
    user = User(
        name=body.name.strip(),
        email=body.email,
        username=body.username,
        needs_vehicle=body.vehicle is None,
        role=Role.DRIVER,
        password_hash=hash_password(body.password),
    )
    try:
        db.add(user)
        if body.vehicle is not None:
            db.flush()
            db.add(DriverVehicle(user_id=user.id, **body.vehicle.model_dump()))
        db.commit()
    except IntegrityError as error:
        db.rollback()
        identifier = "username" if body.username else "email"
        raise HTTPException(409, f"An account with this {identifier} already exists") from error
    return TokenResponse(
        access_token=create_access_token(user.id, user.role.value, user.password_hash),
        expires_in=get_settings().JWT_EXPIRE_MINUTES * 60,
    )


@router.get("/vehicles", response_model=list[VehicleOut])
def vehicles(user: CurrentUser, db: DbSession):
    return db.scalars(
        select(DriverVehicle)
        .where(DriverVehicle.user_id == user.id)
        .order_by(DriverVehicle.active.desc(), DriverVehicle.id)
    ).all()


@router.post("/vehicles", response_model=VehicleOut, status_code=201)
def save_vehicle(body: VehicleInput, user: CurrentUser, db: DbSession):
    if user.role != Role.DRIVER:
        raise HTTPException(403, "Vehicle profiles are for drivers")
    # Serialize changes to the active vehicle for this account.
    db.execute(select(User).where(User.id == user.id).with_for_update())
    vehicle = active_vehicle(db, user.id)
    if vehicle is None:
        vehicle = DriverVehicle(user_id=user.id, **body.model_dump())
        db.add(vehicle)
    else:
        for key, value in body.model_dump().items():
            setattr(vehicle, key, value)
    user.needs_vehicle = False
    db.commit()
    return vehicle
