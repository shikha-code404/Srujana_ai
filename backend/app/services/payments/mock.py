from app.models import Payment, Reservation
from app.models.enums import PaymentProvider as ProviderName
from app.services.payments.base import PaymentProvider


class MockProvider(PaymentProvider):
    """Default: records payments rows only; no money moves."""

    name = ProviderName.MOCK

    def _create_hold(self, reservation: Reservation) -> str:
        return f"mock-{reservation.id}"

    def _send_refund(self, payment: Payment) -> None:
        return None
