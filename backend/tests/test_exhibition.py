from datetime import datetime
from types import SimpleNamespace
from unittest.mock import Mock

import pytest
from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials

from app.api.deps import get_current_user
from app.api.v1 import auth, reservations
from app.core.config import get_settings
from app.core.security import hash_password
from app.models.enums import Role
from app.schemas.auth import LoginRequest, RegisterRequest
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
    assert resolve(login("replacement")) is row


def test_exhibition_registration(monkeypatch):
    monkeypatch.setattr(get_settings(), "EXHIBITION_MODE", True)
    monkeypatch.setattr(get_settings(), "PUBLIC_REGISTRATION_ENABLED", False)
    db = Mock()
    db.add.side_effect = lambda user: setattr(user, "id", 43)
    body = RegisterRequest(username="visitor", password="test-password", name="Visitor")
    token = auth.register(body, db).access_token
    db.commit.assert_called_once()
    row = db.add.call_args.args[0]
    monkeypatch.setattr(auth.users_repo, "get_by_id", lambda *a: row)
    assert (
        get_current_user(db, HTTPAuthorizationCredentials(scheme="Bearer", credentials=token))
        is row
    )
    assert row.role == Role.DRIVER


@pytest.mark.parametrize(
    "created,email,blocked",
    [
        ("2026-12-18T18:29:59Z", None, False),
        ("2026-12-18T18:30:00Z", None, True),
        ("2026-12-19T18:29:59Z", "driver@example.com", True),
        ("2026-12-19T18:30:00Z", None, False),
        ("2026-12-19T10:00:00Z", "car@demo", False),
        ("2026-12-19T10:00:00Z", "scooter@demo", False),
    ],
)
def test_live_booking_by_signup_date(monkeypatch, created, email, blocked):
    user = SimpleNamespace(
        email=email, created_at=datetime.fromisoformat(created), needs_vehicle=False
    )
    assert reservations.ready_to_book(user) is user
    create = Mock(return_value=SimpleNamespace(reservation=None))
    expire = Mock()
    monkeypatch.setattr(reservations.booking, "create", create)
    monkeypatch.setattr(reservations.booking, "expire_overdue", expire)
    monkeypatch.setattr(reservations, "_run", lambda db, action: action())
    monkeypatch.setattr(reservations, "_availability_result", lambda outcome: outcome)
    body = Mock()
    body.model_dump.return_value = {}
    if blocked:
        with pytest.raises(HTTPException) as exc:
            reservations.create_reservation(body, None, user, Mock())
        assert exc.value.status_code == 403
        expire.assert_not_called()
        create.assert_not_called()
    else:
        reservations.create_reservation(body, None, user, Mock())
        create.assert_called_once_with(None, user)
