"""The one place the application reads the time.

Business code calls `now()`. Tests and the demo scenario (and the Stage 6 demo clock)
replace the provider with `set_provider`.
"""

from collections.abc import Callable
from datetime import UTC, datetime, timedelta, timezone

# India has no daylight saving, so a fixed offset is enough.
IST = timezone(timedelta(hours=5, minutes=30), "IST")


def local(moment: datetime) -> datetime:
    """For messages shown to people. Storage and APIs stay timezone-aware."""
    return moment.astimezone(IST)


def real_now() -> datetime:
    """Wall-clock time. Only for things that must ignore a demo clock, such as token expiry."""
    return datetime.now(UTC)


_provider: Callable[[], datetime] = real_now


def now() -> datetime:
    """Always UTC, whatever zone the provider uses."""
    return _provider().astimezone(UTC)


def set_provider(provider: Callable[[], datetime]) -> None:
    global _provider
    _provider = provider


def reset() -> None:
    set_provider(real_now)
