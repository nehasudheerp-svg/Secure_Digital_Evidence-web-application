"""CLI script to securely create the first administrator account.

Public registration (`POST /api/auth/register`) always creates an `investigator`.
Use this local CLI script to provision an `administrator` account safely.

Usage (from backend/):
    python scripts/create_admin.py
    python scripts/create_admin.py --username admin --email admin@example.com --full-name "System Admin"
"""

from __future__ import annotations

import argparse
import getpass
import re
import sys
from pathlib import Path

from sqlalchemy import or_
from sqlalchemy.orm import Session

BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from auth import hash_password  # noqa: E402
from database import SessionLocal, init_db  # noqa: E402
from models import User, UserRole  # noqa: E402

_USERNAME_RE = re.compile(r"^[a-zA-Z0-9_.-]{3,64}$")


def create_admin_account(
    db: Session,
    *,
    username: str,
    email: str,
    full_name: str,
    password: str,
) -> User:
    """Validate and insert an administrator user into the database."""
    cleaned_username = (username or "").strip()
    cleaned_email = (email or "").strip().lower()
    cleaned_name = (full_name or "").strip()

    if not _USERNAME_RE.match(cleaned_username):
        raise ValueError(
            "Username must be 3-64 characters and contain only letters, numbers, '.', '_', or '-'."
        )
    if "@" not in cleaned_email or "." not in cleaned_email.split("@")[-1]:
        raise ValueError("Please provide a valid email address.")
    if len(cleaned_name) < 2:
        raise ValueError("Full name must be at least 2 characters long.")
    if not password or len(password) < 8:
        raise ValueError("Password must be at least 8 characters long.")

    existing = (
        db.query(User)
        .filter(or_(User.username == cleaned_username, User.email == cleaned_email))
        .first()
    )
    if existing is not None:
        raise ValueError(
            f"A user with username '{cleaned_username}' or email '{cleaned_email}' already exists."
        )

    admin = User(
        username=cleaned_username,
        email=cleaned_email,
        full_name=cleaned_name,
        hashed_password=hash_password(password),
        role=UserRole.ADMINISTRATOR.value,
        is_active=True,
    )
    db.add(admin)
    db.commit()
    db.refresh(admin)
    return admin


def main() -> None:
    parser = argparse.ArgumentParser(description="Create an administrator account.")
    parser.add_argument("--username", help="Admin username (3-64 chars)")
    parser.add_argument("--email", help="Admin email address")
    parser.add_argument("--full-name", help="Admin full name")
    parser.add_argument(
        "--password-stdin",
        action="store_true",
        help="Read password from stdin instead of interactive prompt",
    )
    args = parser.parse_args()

    init_db()

    username = args.username or input("Admin username: ").strip()
    email = args.email or input("Admin email: ").strip()
    full_name = args.full_name or input("Admin full name: ").strip()

    if args.password_stdin:
        password = sys.stdin.readline().rstrip("\r\n")
        confirm = password
    else:
        password = getpass.getpass("Admin password (min 8 chars): ")
        confirm = getpass.getpass("Confirm admin password: ")

    if password != confirm:
        print("Error: Passwords do not match.", file=sys.stderr)
        sys.exit(1)

    with SessionLocal() as db:
        try:
            admin = create_admin_account(
                db,
                username=username,
                email=email,
                full_name=full_name,
                password=password,
            )
        except ValueError as exc:
            print(f"Error: {exc}", file=sys.stderr)
            sys.exit(1)

    print(
        f"Administrator account created successfully: "
        f"id={admin.id}, username='{admin.username}', email='{admin.email}', role='{admin.role}'."
    )


if __name__ == "__main__":
    main()
