import json
import os
import tempfile
from pathlib import Path

os.environ.setdefault("DATABASE_URL", "duckdb:///:memory:")

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from app import models, crud
from app.sync_service import FileSyncService


def _setup_db():
    engine = create_engine("duckdb:///:memory:")
    models.Base.metadata.create_all(bind=engine)
    return sessionmaker(bind=engine)()


def test_sync_flat_school():
    db = _setup_db()
    with tempfile.TemporaryDirectory() as tmpdir:
        school_dir = Path(tmpdir) / "test_school"
        school_dir.mkdir()
        problems = [
            {"name": "Alpha", "grade": "6a", "height": 4.0, "positions": [[40.0, -3.0, 100.0]]},
            {"name": "Beta", "grade": "7a", "height": 5.5, "positions": []},
        ]
        (school_dir / "problems.json").write_text(json.dumps(problems))

        stats = FileSyncService(base_path=tmpdir).scan_and_sync(db)

        assert stats["schools"] == 1
        assert stats["routes"] == 2
        assert crud.get_schools(db)[0].name == "Test School"


def test_sync_hierarchical():
    db = _setup_db()
    with tempfile.TemporaryDirectory() as tmpdir:
        block = Path(tmpdir) / "my_school" / "my_sector" / "my_block"
        block.mkdir(parents=True)
        (block / "problems.json").write_text(json.dumps([
            {"name": "R1", "grade": "5b", "height": 3.0, "positions": []}
        ]))

        stats = FileSyncService(base_path=tmpdir).scan_and_sync(db)

        assert stats == {"schools": 1, "sectors": 1, "blocks": 1, "routes": 1}


def test_sync_idempotent():
    db = _setup_db()
    with tempfile.TemporaryDirectory() as tmpdir:
        school_dir = Path(tmpdir) / "school"
        school_dir.mkdir()
        (school_dir / "problems.json").write_text(json.dumps([
            {"name": "R1", "grade": "6a", "height": 4.0, "positions": []}
        ]))

        service = FileSyncService(base_path=tmpdir)
        stats1 = service.scan_and_sync(db)
        stats2 = service.scan_and_sync(db)

        assert stats1["routes"] == 1
        assert stats2["routes"] == 0
