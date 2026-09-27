import json
import os
import tempfile
from pathlib import Path

import pytest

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


def test_sync_same_route_name_in_different_blocks():
    """Route identity is (name, block): same name in two blocks must both import."""
    db = _setup_db()
    with tempfile.TemporaryDirectory() as tmpdir:
        for block_name in ("block_a", "block_b"):
            block = Path(tmpdir) / "school" / "sector" / block_name
            block.mkdir(parents=True)
            (block / "problems.json").write_text(json.dumps([
                {"name": "Same Name", "grade": "6a", "height": 4.0, "positions": []}
            ]))

        stats = FileSyncService(base_path=tmpdir).scan_and_sync(db)

        assert stats["routes"] == 2
        assert db.query(models.Route).count() == 2


def test_sync_stats_count_created_not_visited():
    """Re-imports report zeros: stats count created entities, not directories."""
    db = _setup_db()
    with tempfile.TemporaryDirectory() as tmpdir:
        block = Path(tmpdir) / "school" / "sector" / "block"
        block.mkdir(parents=True)
        (block / "problems.json").write_text(json.dumps([
            {"name": "R1", "grade": "6a", "height": 4.0, "positions": []}
        ]))

        service = FileSyncService(base_path=tmpdir)
        service.scan_and_sync(db)
        second = service.scan_and_sync(db)

        assert second == {"schools": 0, "sectors": 0, "blocks": 0, "routes": 0}


def test_sync_failure_rolls_back_partial_import(monkeypatch):
    """A failed import must leave nothing behind: no partial commits."""
    db = _setup_db()
    with tempfile.TemporaryDirectory() as tmpdir:
        school_dir = Path(tmpdir) / "school"
        school_dir.mkdir()
        (school_dir / "problems.json").write_text(json.dumps([
            {"name": "R1", "grade": "6a", "height": 4.0, "positions": []}
        ]))

        def boom(*args, **kwargs):
            raise RuntimeError("boom")

        monkeypatch.setattr(crud, "create_route", boom)
        with pytest.raises(RuntimeError):
            FileSyncService(base_path=tmpdir).scan_and_sync(db)
        db.rollback()

        assert db.query(models.School).count() == 0


def test_sync_block_h3_from_splat():
    db = _setup_db()
    with tempfile.TemporaryDirectory() as tmpdir:
        block = Path(tmpdir) / "school" / "sector" / "block"
        block.mkdir(parents=True)
        # georeferenced splat: xyz == lat/lng/alt
        buf = bytearray()
        import struct
        for (x, y, z) in [(40.41, -3.71, 1000.0), (40.42, -3.72, 1001.0)]:
            buf += struct.pack("<3f", x, y, z)
            buf += struct.pack("<3f", 1, 1, 1)
            buf += struct.pack("<4B", 255, 255, 255, 255)
            buf += struct.pack("<4B", 0, 0, 0, 0)
        (block / "model.splat").write_bytes(bytes(buf))

        stats = FileSyncService(base_path=tmpdir).scan_and_sync(db)

        assert stats["blocks"] == 1
        b = db.query(models.Block).first()
        assert b.h3_index is not None
        assert len(b.h3_index) == 15
        assert b.centroid_lat == pytest.approx(40.415, abs=1e-4)
        assert b.centroid_lng == pytest.approx(-3.715, abs=1e-4)
