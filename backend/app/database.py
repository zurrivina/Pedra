import os
import threading
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker
from sqlalchemy.pool import NullPool

# Use absolute path to avoid dependency on current working directory.
ROOT_DIR = Path(__file__).resolve().parents[2]
# Single source of truth for the 3dmodels/ root (static mount + sync).
MODELS_DIR = Path(os.getenv("MODELS_DIR", str(ROOT_DIR / "3dmodels"))).resolve()
# Demo deploy: public bucket holding the same tree (model.opt.glb only); unset = serve from MODELS_DIR.
MODELS_BASE_URL = os.getenv("MODELS_BASE_URL", "").rstrip("/")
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
