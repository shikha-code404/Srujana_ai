from decimal import Decimal
from types import SimpleNamespace

import httpx
import pytest

from app.services.payments import PaymentError, RazorpayProvider


def _provider(handler):
    return RazorpayProvider("rzp_test_dummy", "dummy", transport=httpx.MockTransport(handler))


def test_live_keys_are_refused():
    with pytest.raises(ValueError, match="TEST keys"):
        RazorpayProvider("rzp_live_anything", "secret")


def test_hold_creates_an_order_in_paise():
    seen = []

    def handler(request):
        seen.append((request.method, request.url.path, request.read()))
        return httpx.Response(200, json={"id": "order_1"})

    reservation = SimpleNamespace(id=7, deposit_amount=Decimal("100.00"))

    assert _provider(handler)._create_hold(reservation) == "order_1"
    assert seen[0][:2] == ("POST", "/v1/orders")
    assert b'"amount":10000' in seen[0][2].replace(b" ", b"")


@pytest.mark.parametrize(("status", "refunds"), [("captured", 1), ("failed", 0)])
def test_only_captured_payments_are_refunded(status, refunds):
    paths = []

    def handler(request):
        paths.append(request.url.path)
        return httpx.Response(200, json={"items": [{"id": "pay_1", "status": status}]})

    _provider(handler)._send_refund(SimpleNamespace(provider_ref="order_1"))

    assert paths.count("/v1/payments/pay_1/refund") == refunds


def test_gateway_errors_are_wrapped():
    reservation = SimpleNamespace(id=1, deposit_amount=Decimal("100"))

    with pytest.raises(PaymentError):
        _provider(lambda request: httpx.Response(500))._create_hold(reservation)
