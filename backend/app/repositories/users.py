from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import User


def get_by_id(db: Session, user_id: int) -> User | None:
    return db.get(User, user_id)


def get_by_login(db: Session, *, email: str | None, username: str | None) -> User | None:
    if username is not None:
        return db.scalar(select(User).where(User.username == username))
    if email is not None:
        return db.scalar(select(User).where(User.email == email))
    return None
