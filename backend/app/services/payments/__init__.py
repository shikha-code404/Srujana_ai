from functools import lru_cache

from app.core.config import get_settings
from app.services.payments.base import PaymentError, PaymentProvider
from app.services.payments.mock import MockProvider
from app.services.payments.razorpay import RazorpayProvider

__all__ = ["MockProvider", "PaymentError", "PaymentProvider", "RazorpayProvider", "get_provider"]


@lru_cache
def get_provider() -> PaymentProvider:
    """Razorpay test mode only when both keys are set, otherwise the mock."""
    settings = get_settings()
    secret = settings.RAZORPAY_KEY_SECRET
    if settings.RAZORPAY_KEY_ID and secret and secret.get_secret_value():
        return RazorpayProvider(settings.RAZORPAY_KEY_ID, secret.get_secret_value())
    return MockProvider()
