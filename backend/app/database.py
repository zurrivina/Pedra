import os
import shutil
import threading
from datetime import datetime
from pathlib import Path

from sqlalchemy import create_engine, text
from sqlalchemy.orm import declarative_base, sessionmaker
from sqlalchemy.pool import NullPool

# Use absolute path to avoid dependency on current working directory.
ROOT_DIR = Path(__file__).resolve().parents[2]
# Single source of truth for the 3dmodels/ root (static mount + sync).
MODELS_DIR = Path(os.getenv("MODELS_DIR", str(ROOT_DIR / "3dmodels"))).resolve()
DB_PATH = ROOT_DIR / "databases" / "main.duckdb"
DB_PATH.parent.mkdir(parents=True, exist_ok=True)
SQLALCHEMY_DATABASE_URL = os.getenv("DATABASE_URL", f"duckdb:///{DB_PATH.as_posix()}")

# ponytail: NullPool — DuckDB allows a single writer per file; pooled
# re-opens of the same file collide. One connection, handed out one at a time.
engine = create_engine(SQLALCHEMY_DATABASE_URL, poolclass=NullPool)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()

# NullPool gives every session its own connection, and DuckDB rejects a second
# concurrent attach of the same file ("Unique file handle conflict") — fires
# whenever the frontend does parallel fetches. Serialize session lifetime so
# only one connection exists at a time.
_DB_LOCK = threading.Lock()


def get_db():
    with _DB_LOCK:
        db = SessionLocal()
        try:
            yield db
        finally:
            db.close()


def backup_database(db, dest_dir) -> Path:
    """Checkpoint the WAL into the file, then copy it to a timestamped file in dest_dir.

    `db` must be a session holding _DB_LOCK (get_db) or the only one open (CLI):
    DuckDB locks the file per process, so only the process that owns it can do this.
    """
    src = db.get_bind().url.database
    if not src or src == ":memory:":
        raise ValueError("Cannot back up an in-memory database")
    db.execute(text("CHECKPOINT"))
    dest = Path(dest_dir)
    dest.mkdir(parents=True, exist_ok=True)
    out = dest / f"{Path(src).stem}-{datetime.now():%Y%m%d-%H%M%S}.duckdb"
    shutil.copy2(src, out)
    return out
