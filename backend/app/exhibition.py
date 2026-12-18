"""Prepare unique secrets offline. Apply only to the explicitly selected database."""

import argparse
import json
import secrets
from pathlib import Path

from sqlalchemy import select

from app.core.security import hash_password, verify_password
from app.seed.data import DEMO_PASSWORD, USERS

TEAM = {email for _, email, _ in USERS} | {
    "kavya@demo",
    "car@demo",
    "scooter@demo",
    "showcase-traffic@demo.invalid",
}
FILE = Path(__file__).resolve().parents[2] / ".exhibition-private" / "team.json"


def legacy(user):
    return verify_password(DEMO_PASSWORD, user.password_hash)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    if not args.apply:
        FILE.parent.mkdir(mode=0o700, exist_ok=True)
        with FILE.open("x", encoding="utf8") as out:
            json.dump({email: secrets.token_urlsafe(24) for email in sorted(TEAM)}, out, indent=2)
        return
    from app.db.session import SessionLocal
    from app.models import User

    passwords = json.loads(FILE.read_text("utf8"))
    if (
        set(passwords) != TEAM
        or len(set(passwords.values())) != len(TEAM)
        or any(len(p) < 24 for p in passwords.values())
    ):
        raise ValueError("Invalid credential file")
    with SessionLocal.begin() as db:
        rows = list(db.scalars(select(User).where(User.email.in_(TEAM)).with_for_update()))
        if not rows:
            raise ValueError("No matching accounts")
        for user in rows:
            user.password_hash = hash_password(passwords[user.email])
        print("Matching accounts:", len(rows))


if __name__ == "__main__":
    main()
