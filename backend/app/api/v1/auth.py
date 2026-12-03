from functools import lru_cache

from fastapi import APIRouter, HTTPException, status

from app.api.deps import CurrentUser, DbSession
from app.core.config import get_settings
from app.core.security import create_access_token, hash_password, verify_password
from app.repositories import users as users_repo
from app.schemas.auth import LoginRequest, TokenResponse, UserOut

router = APIRouter()


@lru_cache
def _dummy_hash() -> str:
    return hash_password("no-such-user")


@router.post("/login", response_model=TokenResponse)
def login(body: LoginRequest, db: DbSession) -> TokenResponse:
    user = users_repo.get_by_email(db, body.email)
    # Verify even for unknown emails, so response time does not reveal who has an account.
    valid = verify_password(body.password, user.password_hash if user else _dummy_hash())
    if user is None or not valid:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Wrong email or password")
    return TokenResponse(
        access_token=create_access_token(user.id, user.role.value),
        expires_in=get_settings().JWT_EXPIRE_MINUTES * 60,
    )


@router.get("/me", response_model=UserOut)
def me(user: CurrentUser) -> UserOut:
    return UserOut.model_validate(user)
