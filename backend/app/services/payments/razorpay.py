"""Razorpay, TEST MODE ONLY.

A hold creates a test order. Money is only taken once a checkout page pays that order,
which arrives with the frontend; until then a refund finds no captured payment.
"""

import logging

import httpx

from app.models import Payment, Reservation
from app.models.enums import PaymentProvider as ProviderName
from app.services.payments.base import PaymentError, PaymentProvider

log = logging.getLogger(__name__)

API_URL = "https://api.razorpay.com/v1"


class RazorpayProvider(PaymentProvider):
    name = ProviderName.RAZORPAY

    def __init__(
        self, key_id: str, key_secret: str, transport: httpx.BaseTransport | None = None
    ) -> None:
        if not key_id.startswith("rzp_test_"):
            raise ValueError("Only Razorpay TEST keys (rzp_test_...) are allowed")
        self._client = httpx.Client(
            base_url=API_URL, auth=(key_id, key_secret), timeout=10, transport=transport
        )

    def _request(self, method: str, path: str, **kwargs) -> dict:
        try:
            response = self._client.request(method, path, **kwargs)
            response.raise_for_status()
            return response.json()
        except (httpx.HTTPError, ValueError) as exc:
            raise PaymentError(f"Razorpay {method} {path} failed") from exc

    def _create_hold(self, reservation: Reservation) -> str:
        order = self._request(
            "POST",
            "/orders",
            json={
                "amount": int(reservation.deposit_amount * 100),  # paise
                "currency": "INR",
                "receipt": f"reservation-{reservation.id}",
            },
        )
        return order["id"]

    def _send_refund(self, payment: Payment) -> None:
        paid = self._request("GET", f"/orders/{payment.provider_ref}/payments")
        captured = [p for p in paid.get("items", []) if p.get("status") == "captured"]
        if not captured:
            log.info("order %s was never paid; nothing to refund", payment.provider_ref)
        for item in captured:
            self._request("POST", f"/payments/{item['id']}/refund", json={})
