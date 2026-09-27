import os
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker
from sqlalchemy.pool import NullPool

# Use absolute path to avoid dependency on current working directory.
ROOT_DIR = Path(__file__).resolve().parents[2]
DB_PATH = ROOT_DIR / "databases" / "main.duckdb"
DB_PATH.parent.mkdir(parents=True, exist_ok=True)
SQLALCHEMY_DATABASE_URL = os.getenv("DATABASE_URL", f"duckdb:///{DB_PATH.as_posix()}")

# ponytail: NullPool — DuckDB allows a single writer per file; pooled
# re-opens of the same file collide. One connection, handed out one at a time.
engine = create_engine(SQLALCHEMY_DATABASE_URL, poolclass=NullPool)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
