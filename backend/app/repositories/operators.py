from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import OperatorUser, Station


def manages(db: Session, user_id: int, station: Station) -> bool:
    found = db.scalar(
        select(OperatorUser.user_id).where(
            OperatorUser.user_id == user_id, OperatorUser.operator_id == station.operator_id
        )
    )
    return found is not None
