"""Writes the OpenAPI schema the frontend generates its types from.

python -m app.export_openapi
"""

import json
import os
from pathlib import Path

TARGET = Path(__file__).resolve().parents[2] / "frontend" / "lib" / "api" / "openapi.json"


def main() -> None:
    # Building the schema needs settings to exist, but connects to nothing.
    os.environ.setdefault("DATABASE_URL", "postgresql+psycopg://u:p@localhost:5432/unused")
    os.environ.setdefault("REDIS_URL", "redis://localhost:6379/0")
    os.environ.setdefault("JWT_SECRET", "schema-export-only-not-a-real-secret")
    from app.main import app

    TARGET.parent.mkdir(parents=True, exist_ok=True)
    TARGET.write_text(json.dumps(app.openapi(), indent=2) + "\n", encoding="utf-8", newline="\n")
    print(f"wrote {TARGET}")


if __name__ == "__main__":
    main()
