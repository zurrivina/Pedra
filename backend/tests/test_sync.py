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


def test_sync_updates_existing_route_from_source():
    """Files are the source of truth: re-sync refreshes mutable route fields
    (grade edits and geometry fixes must propagate without wiping the DB)."""
    db = _setup_db()
    with tempfile.TemporaryDirectory() as tmpdir:
        school_dir = Path(tmpdir) / "school"
        school_dir.mkdir()
        problems_file = school_dir / "problems.json"
        problems_file.write_text(json.dumps([
            {"name": "R1", "grade": "6a", "height": 4.0, "positions": []}
        ]))

        service = FileSyncService(base_path=tmpdir)
        service.scan_and_sync(db)

        problems_file.write_text(json.dumps([
            {"name": "R1", "grade": "7a", "height": 5.5,
             "positions": [{"lat": 43.32, "lon": -8.90, "height": 87.66}]}
        ]))
        stats = service.scan_and_sync(db)

        assert stats["routes"] == 0  # nothing created, but data refreshed
        route = db.query(models.Route).one()
        assert route.grade == "7a"
        assert route.height == 5.5
        assert route.geometry == "POINTZ(-8.9 43.32 87.66)"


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


def test_sync_block_h3_from_tileset():
    db = _setup_db()
    with tempfile.TemporaryDirectory() as tmpdir:
        block = Path(tmpdir) / "school" / "sector" / "block"
        block.mkdir(parents=True)
        # WebODM georeferences via the tileset ECEF transform (splat xyz is local)
        from tests.test_geo import ECEF_TRANSLATION, _write_tileset
        _write_tileset(block, ECEF_TRANSLATION)

        stats = FileSyncService(base_path=tmpdir).scan_and_sync(db)

        assert stats["blocks"] == 1
        b = db.query(models.Block).first()
        assert b.centroid_lat == pytest.approx(43.32056, abs=1e-4)
        assert b.centroid_lng == pytest.approx(-8.90623, abs=1e-4)
        assert b.h3_index is not None
        assert len(b.h3_index) == 15


def test_sync_refreshes_existing_block_location():
    """Re-sync must heal stale block locations (files are the source of truth)."""
    db = _setup_db()
    with tempfile.TemporaryDirectory() as tmpdir:
        block = Path(tmpdir) / "school" / "sector" / "block"
        block.mkdir(parents=True)

        service = FileSyncService(base_path=tmpdir)
        service.scan_and_sync(db)
        assert db.query(models.Block).first().centroid_lat is None

        from tests.test_geo import ECEF_TRANSLATION, _write_tileset
        _write_tileset(block, ECEF_TRANSLATION)
        service.scan_and_sync(db)

        b = db.query(models.Block).first()
        assert b.centroid_lat == pytest.approx(43.32056, abs=1e-4)
        assert b.h3_index is not None
