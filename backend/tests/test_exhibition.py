from types import SimpleNamespace

import pytest
from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials

from app.api.deps import get_current_user
from app.api.v1 import auth
from app.core.config import get_settings
from app.core.security import hash_password
from app.models.enums import Role
from app.schemas.auth import LoginRequest
from app.seed.data import DEMO_PASSWORD


def test_private_access(monkeypatch):
    monkeypatch.setattr(get_settings(), "EXHIBITION_MODE", True)
    row = SimpleNamespace(
        id=3, email="car@demo", role=Role.DRIVER, password_hash=hash_password(DEMO_PASSWORD)
    )
    monkeypatch.setattr(auth.users_repo, "get_by_login", lambda *a, **kw: row)
    monkeypatch.setattr(auth.users_repo, "get_by_id", lambda *a: row)

    def login(password):
        return auth.login(LoginRequest(email=row.email, password=password), None).access_token

    with pytest.raises(HTTPException) as exc:
        login(DEMO_PASSWORD)
    assert exc.value.status_code == 401
    with pytest.raises(HTTPException) as exc:
        auth.register(None, None)
    assert exc.value.status_code == 403
    password = "temporary-automated-test"
    row.password_hash = hash_password(password)
    token = login(password)

    def resolve(value):
        return get_current_user(
            None, HTTPAuthorizationCredentials(scheme="Bearer", credentials=value)
        )

    assert resolve(token) is row
    with pytest.raises(HTTPException):
        resolve(auth.stream_ticket(row)["ticket"])
    row.password_hash = hash_password("replacement")
    with pytest.raises(HTTPException):
        resolve(token)
    row.email = "visitor@example.com"
    with pytest.raises(HTTPException):
        login("replacement")
