import argparse
import sys

from .database import SessionLocal, backup_database
from .models import User


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(prog="python -m app.cli")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("make-admin", help="grant admin rights to a user").add_argument("username")
    sub.add_parser(
        "backup", help="copy the DB to dest_dir (only while the app is stopped; else POST /api/v1/admin/backup)"
    ).add_argument("dest_dir")
    args = parser.parse_args(argv)

    if args.command == "backup":
        # DuckDB's file lock is per process, even for read-only opens.
        with SessionLocal() as db:
            print(backup_database(db, args.dest_dir))
        return 0

    with SessionLocal() as db:
        user = db.query(User).filter_by(username=args.username).first()
        if user is None:
            print(f"User {args.username!r} not found", file=sys.stderr)
            return 1
        user.is_admin = True
        db.commit()
    print(f"{args.username} is now an admin")
    return 0


if __name__ == "__main__":
    sys.exit(main())
