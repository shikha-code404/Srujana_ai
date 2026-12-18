import hmac
from datetime import timedelta

import jwt
from passlib.context import CryptContext

from app.core import clock
from app.core.config import get_settings

ALGORITHM = "HS256"
_pwd = CryptContext(schemes=["bcrypt"], deprecated="auto")


def hash_password(password: str) -> str:
    return _pwd.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    return _pwd.verify(password, password_hash)


def binding(password_hash: str) -> str:
    return hmac.digest(
        get_settings().JWT_SECRET.get_secret_value().encode(), password_hash.encode(), "sha256"
    ).hex()


def create_access_token(user_id: int, role: str, password_hash: str = "") -> str:
    settings = get_settings()
    now = clock.real_now()  # token expiry must ignore any demo clock
    payload = {
        "sub": str(user_id),
        "credential": binding(password_hash),
        "role": role,
        "iat": now,
        "exp": now + timedelta(minutes=settings.JWT_EXPIRE_MINUTES),
    }
    return jwt.encode(payload, settings.JWT_SECRET.get_secret_value(), algorithm=ALGORITHM)


def decode_access_token(token: str) -> dict:
    """Raises jwt.InvalidTokenError if the token is bad or expired."""
    return jwt.decode(
        token,
        get_settings().JWT_SECRET.get_secret_value(),
        algorithms=[ALGORITHM],
        options={"require": ["sub", "role", "exp"]},
    )
