import os
import shutil
import tempfile
from pathlib import Path

import pytest

# All env that app modules read at import time must be set BEFORE any
# `from app...` import in the test modules.
_test_root = Path(tempfile.mkdtemp(prefix="pedra_test_"))

# ponytail: DuckDB :memory: creates per-connection databases, breaking tests
# that need shared tables. Use a temp file so all connections share state.
os.environ.setdefault("DATABASE_URL", f"duckdb:///{(_test_root / 'test.duckdb').as_posix()}")
os.environ.setdefault("SECRET_KEY", "test-secret-key")
# Point the metadata endpoint at an isolated dir so path-traversal tests
# can place victim files next to it (never in the real 3dmodels/).
os.environ.setdefault("UPLOADS_DIR", str(_test_root / "uploads"))


@pytest.fixture(scope="session", autouse=True)
def _cleanup_test_root():
    yield
    shutil.rmtree(_test_root, ignore_errors=True)
