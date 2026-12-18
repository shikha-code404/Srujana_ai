from abc import ABC, abstractmethod
from decimal import Decimal

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core import clock
from app.models import Payment, Reservation
from app.models.enums import PaymentProvider as ProviderName
from app.models.enums import PaymentStatus


class PaymentError(Exception):
    """The payment gateway refused or could not be reached."""


class PaymentProvider(ABC):
    """One payments row per reservation: held, then applied, refunded or kept."""

    name: ProviderName

    def hold(self, db: Session, reservation: Reservation) -> Payment:
        payment = Payment(
            reservation_id=reservation.id,
            provider=self.name,
            provider_ref=self._create_hold(reservation),
            amount=reservation.deposit_amount,
            status=PaymentStatus.HELD,
            created_at=clock.now(),
        )
        db.add(payment)
        db.flush()
        return payment

    def refund(self, db: Session, reservation: Reservation) -> None:
        payment = self._held(db, reservation)
        if payment is not None:
            self._send_refund(payment)
            payment.status = PaymentStatus.REFUNDED

    def keep(self, db: Session, reservation: Reservation) -> None:
        payment = self._held(db, reservation)
        if payment is not None:
            payment.status = PaymentStatus.KEPT

    @staticmethod
    def settle_mock(db: Session, reservation: Reservation, total: Decimal) -> None:
        """Release the unused portion of a simulated hold when the meter closes."""
        payment = db.scalar(
            select(Payment).where(
                Payment.reservation_id == reservation.id,
                Payment.provider == ProviderName.MOCK,
                or_(Payment.status == PaymentStatus.HELD, Payment.applied_amount.is_not(None)),
            )
        )
        if payment is None:
            return
        payment.applied_amount = min(total, payment.amount)
        payment.status = PaymentStatus.APPLIED if payment.applied_amount else PaymentStatus.REFUNDED

    @staticmethod
    def _held(db: Session, reservation: Reservation) -> Payment | None:
        return db.scalar(
            select(Payment).where(
                Payment.reservation_id == reservation.id, Payment.status == PaymentStatus.HELD
            )
        )

    @abstractmethod
    def _create_hold(self, reservation: Reservation) -> str:
        """Returns the gateway's reference."""

    @abstractmethod
    def _send_refund(self, payment: Payment) -> None: ...
