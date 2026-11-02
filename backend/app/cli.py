import argparse
import sys

from . import models
from .database import MODELS_DIR, SessionLocal, engine
from .models import User
from .sync_service import FileSyncService


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(prog="python -m app.cli")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("make-admin", help="grant admin rights to a user").add_argument("username")
    sub.add_parser("sync", help="import MODELS_DIR into the DB (creates it if missing)")
    args = parser.parse_args(argv)

    if args.command == "sync":
        models.Base.metadata.create_all(bind=engine)
        with SessionLocal() as db:
            stats = FileSyncService(str(MODELS_DIR)).scan_and_sync(db)
            db.commit()
        print(f"Imported {stats}")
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
