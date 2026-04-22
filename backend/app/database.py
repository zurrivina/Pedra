import os
from pathlib import Path
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base

USE_POSTGRES = os.getenv("USE_POSTGRES", "false").lower() == "true"


if USE_POSTGRES:
    SQLALCHEMY_DATABASE_URL = "postgresql://user:password@localhost/dbname"
else:
    # Use absolute path to avoid dependency on current working directory.
    ROOT_DIR = Path(__file__).resolve().parents[2]  # /.../workspace/pedra
    DB_PATH = ROOT_DIR / "databases" / "main.duckdb"
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    SQLALCHEMY_DATABASE_URL = os.getenv("DATABASE_URL", f"duckdb:///{DB_PATH.as_posix()}")

engine = create_engine(SQLALCHEMY_DATABASE_URL)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()