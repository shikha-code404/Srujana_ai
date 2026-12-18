from enum import StrEnum

from sqlalchemy import CheckConstraint
from sqlalchemy import Enum as SAEnum


class Role(StrEnum):
    DRIVER = "driver"
    OPERATOR = "operator"
    PLANNER = "planner"
    ADMIN = "admin"


class ChargerType(StrEnum):
    AC = "AC"
    DC = "DC"


class Connector(StrEnum):
    CCS2 = "CCS2"
    TYPE2 = "Type 2"
    CHADEMO = "CHAdeMO"
    LECCS = "LECCS"
    TYPE6 = "Type 6"
    PROPRIETARY = "Proprietary"

    @property
    def two_wheeler(self) -> bool:
        return self in (Connector.LECCS, Connector.TYPE6, Connector.PROPRIETARY)


class ChargerStatus(StrEnum):
    AVAILABLE = "available"
    CHARGING = "charging"
    OCCUPIED = "occupied"
    RESERVED = "reserved"
    FAULTY = "faulty"
    OFFLINE = "offline"


class ReservationStatus(StrEnum):
    BOOKED = "booked"
    CHECKED_IN = "checked_in"
    COMPLETED = "completed"
    EXPIRED = "expired"
    CANCELLED = "cancelled"


class UnmetReason(StrEnum):
    ALL_FULL = "all_full"
    NONE_COMPATIBLE = "none_compatible"
    CHARGER_FAULTY = "charger_faulty"


class PaymentProvider(StrEnum):
    MOCK = "mock"
    RAZORPAY = "razorpay"


class PaymentStatus(StrEnum):
    HELD = "held"
    REFUNDED = "refunded"
    KEPT = "kept"
    APPLIED = "applied"


class VehicleClass(StrEnum):
    TWO_W = "2W"
    THREE_W = "3W"
    FOUR_W = "4W"
    OTHER = "other"


def str_enum(enum_cls: type[StrEnum]) -> SAEnum:
    """VARCHAR column holding the enum *values*. Pair it with `enum_check`."""
    return SAEnum(
        enum_cls,
        native_enum=False,
        create_constraint=False,
        length=20,
        values_callable=lambda e: [m.value for m in e],
    )


def enum_check(column: str, enum_cls: type[StrEnum]) -> CheckConstraint:
    values = ", ".join(f"'{m.value}'" for m in enum_cls)
    return CheckConstraint(f"{column} IN ({values})", name=f"{column}_valid")
