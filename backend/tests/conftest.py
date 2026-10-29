import os
import shutil
import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

# All env that app modules read at import time must be set BEFORE any
# `from app...` import in the test modules.
_test_root = Path(tempfile.mkdtemp(prefix="pedra_test_"))

# ponytail: DuckDB :memory: creates per-connection databases, breaking tests
# that need shared tables. Use a temp file so all connections share state.
os.environ.setdefault("DATABASE_URL", f"duckdb:///{(_test_root / 'test.duckdb').as_posix()}")
os.environ.setdefault("SECRET_KEY", "test-secret-key")
# Point the metadata endpoint at an isolated dir so path-traversal tests
# can place victim files next to it (never in the real 3dmodels/).
os.environ.setdefault("MODELS_DIR", str(_test_root / "uploads"))


@pytest.fixture(scope="session", autouse=True)
def _cleanup_test_root():
    yield
    shutil.rmtree(_test_root, ignore_errors=True)


# App imports must follow the env setup above.
from app import models  # noqa: E402
from app.database import get_db  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture()
def db_session(tmp_path):
    # File-based, not :memory:: duckdb's memory pool is thread-local and
    # TestClient runs endpoints in another thread, which would see an
    # empty database.
    engine = create_engine(f"duckdb:///{(tmp_path / 'test.duckdb').as_posix()}")
    models.Base.metadata.create_all(bind=engine)
    yield sessionmaker(bind=engine)()
    engine.dispose()


@pytest.fixture()
def client(db_session):
    def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def _auth_headers(client, db_session=None, name="tester", admin=False):
    client.post("/api/v1/auth/register", json={
        "username": name, "email": f"{name}@example.com", "password": "secret123",
    })
    if admin:
        db_session.query(models.User).filter_by(username=name).update({"is_admin": True})
        db_session.commit()
    resp = client.post("/api/v1/auth/token", data={"username": name, "password": "secret123"})
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


@pytest.fixture()
def admin_headers(client, db_session):
    return _auth_headers(client, db_session, "boss", admin=True)
