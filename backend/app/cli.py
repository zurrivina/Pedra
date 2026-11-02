import argparse
import sys

from .database import SessionLocal
from .models import User


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(prog="python -m app.cli")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("make-admin", help="grant admin rights to a user").add_argument("username")
    args = parser.parse_args(argv)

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
