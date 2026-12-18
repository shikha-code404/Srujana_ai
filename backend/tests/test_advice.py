from types import SimpleNamespace
from unittest.mock import Mock

import httpx
import pytest
from fastapi import HTTPException
from pydantic import SecretStr

from app.api.v1 import advice
from app.models.enums import Role


@pytest.fixture
def service(monkeypatch):
    settings = advice.get_settings()
    monkeypatch.setattr(settings, "GROQ_API_KEY", SecretStr("test-only"))
    monkeypatch.setattr(advice, "_cache", {})
    monkeypatch.setattr(advice, "_calls", advice.deque())
    post = Mock()
    monkeypatch.setattr(httpx, "post", post)
    return post


@pytest.mark.parametrize(
    "role, facts",
    [
        (Role.PLANNER, advice.SiteFacts(kind="site", unmet=10, chargers=2, utilisation=51)),
        (
            Role.DRIVER,
            advice.DestinationFacts(
                kind="destination",
                arrival_pct=20,
                requires_charge=False,
                nearest_km=2,
                expected_free=True,
            ),
        ),
    ],
)
def test_role_and_cache(service, role, facts):
    user = SimpleNamespace(role=role)
    tip = "Check availability before committing to a plan."
    service.return_value.json.return_value = {"choices": [{"message": {"content": tip}}]}
    assert advice.advise(facts, user).tip == tip
    assert advice.advise(facts, user).tip == tip
    service.assert_called_once()
    assert service.call_args.kwargs["json"]["messages"][1]["content"] == facts.model_dump_json()
    with pytest.raises(HTTPException) as exc:
        advice.advise(facts, SimpleNamespace(role=Role.OPERATOR))
    assert exc.value.status_code == 403


def test_fallback(service, monkeypatch):
    user = SimpleNamespace(role=Role.DRIVER)
    facts = advice.DestinationFacts(
        kind="destination",
        arrival_pct=8,
        requires_charge=True,
        nearest_km=None,
        expected_free=False,
    )
    service.side_effect = httpx.ReadTimeout("timeout")
    assert advice.advise(facts, user).tip is None
    service.side_effect = None
    service.return_value.json.return_value = {
        "choices": [{"message": {"content": "Drive another 90 kilometres."}}]
    }
    assert advice.advise(facts, user).tip is None
    monkeypatch.setattr(advice.get_settings(), "GROQ_API_KEY", None)
    assert advice.advise(facts, user).tip is None
    assert service.call_count == 2
