import json
import shutil

import pytest

from app import models, crud
from app.sync_service import FileSyncService


def test_sync_hierarchical(db_session, tmp_path):
    block = tmp_path / "my_school" / "my_sector" / "my_block"
    block.mkdir(parents=True)
    (block / "problems.json").write_text(json.dumps([
        {"name": "R1", "grade": "5b", "height": 3.0, "positions": []}
    ]))

    stats = FileSyncService(base_path=str(tmp_path)).scan_and_sync(db_session)

    assert stats == {"schools": 1, "sectors": 1, "blocks": 1, "routes": 1,
                     "deleted": {"routes": 0, "blocks": 0, "sectors": 0, "schools": 0}}


def test_sync_idempotent(db_session, tmp_path):
    school_dir = tmp_path / "school" / "sector" / "block"
    school_dir.mkdir(parents=True)
    (school_dir / "problems.json").write_text(json.dumps([
        {"name": "R1", "grade": "6a", "height": 4.0, "positions": []}
    ]))

    service = FileSyncService(base_path=str(tmp_path))
    stats1 = service.scan_and_sync(db_session)
    stats2 = service.scan_and_sync(db_session)

    assert stats1["routes"] == 1
    assert stats2["routes"] == 0


def test_sync_updates_existing_route_from_source(db_session, tmp_path):
    """Files are the source of truth: re-sync refreshes mutable route fields
    (grade edits and geometry fixes must propagate without wiping the DB)."""
    school_dir = tmp_path / "school" / "sector" / "block"
    school_dir.mkdir(parents=True)
    problems_file = school_dir / "problems.json"
    problems_file.write_text(json.dumps([
        {"name": "R1", "grade": "6a", "height": 4.0, "positions": []}
    ]))

    service = FileSyncService(base_path=str(tmp_path))
    service.scan_and_sync(db_session)

    problems_file.write_text(json.dumps([
        {"name": "R1", "grade": "7a", "height": 5.5,
         "positions": [{"lat": 43.32, "lon": -8.90, "height": 87.66}]}
    ]))
    stats = service.scan_and_sync(db_session)

    assert stats["routes"] == 0  # nothing created, but data refreshed
    route = db_session.query(models.Route).one()
    assert route.grade == "7a"
    assert route.height == 5.5
    assert route.geometry == "POINTZ(-8.9 43.32 87.66)"


def test_sync_same_route_name_in_different_blocks(db_session, tmp_path):
    """Route identity is (name, block): same name in two blocks must both import."""
    for block_name in ("block_a", "block_b"):
        block = tmp_path / "school" / "sector" / block_name
        block.mkdir(parents=True)
        (block / "problems.json").write_text(json.dumps([
            {"name": "Same Name", "grade": "6a", "height": 4.0, "positions": []}
        ]))

    stats = FileSyncService(base_path=str(tmp_path)).scan_and_sync(db_session)

    assert stats["routes"] == 2
    assert db_session.query(models.Route).count() == 2


def test_sync_stats_count_created_not_visited(db_session, tmp_path):
    """Re-imports report zeros: stats count created entities, not directories."""
    block = tmp_path / "school" / "sector" / "block"
    block.mkdir(parents=True)
    (block / "problems.json").write_text(json.dumps([
        {"name": "R1", "grade": "6a", "height": 4.0, "positions": []}
    ]))

    service = FileSyncService(base_path=str(tmp_path))
    service.scan_and_sync(db_session)
    second = service.scan_and_sync(db_session)

    assert second == {"schools": 0, "sectors": 0, "blocks": 0, "routes": 0,
                      "deleted": {"routes": 0, "blocks": 0, "sectors": 0, "schools": 0}}


def test_sync_failure_rolls_back_partial_import(db_session, tmp_path, monkeypatch):
    """A failed import must leave nothing behind: no partial commits."""
    school_dir = tmp_path / "school" / "sector" / "block"
    school_dir.mkdir(parents=True)
    (school_dir / "problems.json").write_text(json.dumps([
        {"name": "R1", "grade": "6a", "height": 4.0, "positions": []}
    ]))

    def boom(*args, **kwargs):
        raise RuntimeError("boom")

    monkeypatch.setattr(crud, "create_route", boom)
    with pytest.raises(RuntimeError):
        FileSyncService(base_path=str(tmp_path)).scan_and_sync(db_session)
    db_session.rollback()

    assert db_session.query(models.School).count() == 0


def test_sync_block_h3_from_tileset(db_session, tmp_path):
    block = tmp_path / "school" / "sector" / "block"
    block.mkdir(parents=True)
    # WebODM georeferences via the tileset ECEF transform (splat xyz is local)
    from tests.test_geo import ECEF_TRANSLATION, _write_tileset
    _write_tileset(block, ECEF_TRANSLATION)

    stats = FileSyncService(base_path=str(tmp_path)).scan_and_sync(db_session)

    assert stats["blocks"] == 1
    b = db_session.query(models.Block).first()
    assert b.centroid_lat == pytest.approx(43.32056, abs=1e-4)
    assert b.centroid_lng == pytest.approx(-8.90623, abs=1e-4)
    assert b.h3_index is not None
    assert len(b.h3_index) == 15


def test_sync_refreshes_existing_block_location(db_session, tmp_path):
    """Re-sync must heal stale block locations (files are the source of truth)."""
    block = tmp_path / "school" / "sector" / "block"
    block.mkdir(parents=True)

    service = FileSyncService(base_path=str(tmp_path))
    service.scan_and_sync(db_session)
    assert db_session.query(models.Block).first().centroid_lat is None

    from tests.test_geo import ECEF_TRANSLATION, _write_tileset
    _write_tileset(block, ECEF_TRANSLATION)
    service.scan_and_sync(db_session)

    b = db_session.query(models.Block).first()
    assert b.centroid_lat == pytest.approx(43.32056, abs=1e-4)
    assert b.h3_index is not None


# --- deletion: files are the source of truth ---

def _block(root, school, sector, block, routes=("R1",)):
    path = root / school / sector / block
    path.mkdir(parents=True)
    (path / "problems.json").write_text(json.dumps(
        [{"name": r, "grade": "6a", "height": 4.0, "positions": []} for r in routes]
    ))
    return path


def test_sync_deletes_removed_block_and_its_routes(db_session, tmp_path):
    gone = _block(tmp_path, "school", "sector", "gone", routes=("A", "B"))
    _block(tmp_path, "school", "sector", "kept")
    service = FileSyncService(base_path=str(tmp_path))
    service.scan_and_sync(db_session)

    shutil.rmtree(gone)
    stats = service.scan_and_sync(db_session)

    assert stats["deleted"] == {"routes": 2, "blocks": 1, "sectors": 0, "schools": 0}
    assert [b.name for b in db_session.query(models.Block)] == ["Kept"]
    assert [r.block_name for r in db_session.query(models.Route)] == ["Kept"]


def test_sync_rename_is_delete_plus_create(db_session, tmp_path):
    old = _block(tmp_path, "school", "sector", "old_name")
    service = FileSyncService(base_path=str(tmp_path))
    service.scan_and_sync(db_session)

    old.rename(old.parent / "new_name")
    stats = service.scan_and_sync(db_session)

    assert stats["blocks"] == 1
    assert stats["deleted"]["blocks"] == 1
    assert [b.name for b in db_session.query(models.Block)] == ["New Name"]


def test_sync_deletes_removed_sector_and_school(db_session, tmp_path):
    _block(tmp_path, "school_a", "sector_a", "block")
    _block(tmp_path, "school_a", "sector_b", "block")
    _block(tmp_path, "school_b", "sector", "block")
    service = FileSyncService(base_path=str(tmp_path))
    service.scan_and_sync(db_session)

    shutil.rmtree(tmp_path / "school_a" / "sector_b")
    shutil.rmtree(tmp_path / "school_b")
    stats = service.scan_and_sync(db_session)

    assert stats["deleted"] == {"routes": 2, "blocks": 2, "sectors": 2, "schools": 1}
    assert [s.name for s in db_session.query(models.Sector)] == ["Sector A"]
    assert [s.name for s in db_session.query(models.School)] == ["School A"]


@pytest.mark.parametrize("make_root", [
    lambda tmp: tmp / "missing",  # e.g. an unmounted drive
    lambda tmp: (tmp / "empty").mkdir() or tmp / "empty",
])
def test_sync_refuses_missing_or_empty_dir(db_session, tmp_path, make_root):
    _block(tmp_path, "school", "sector", "block")
    FileSyncService(base_path=str(tmp_path)).scan_and_sync(db_session)

    with pytest.raises(ValueError):
        FileSyncService(base_path=str(make_root(tmp_path))).scan_and_sync(db_session)

    assert db_session.query(models.Block).count() == 1
    assert db_session.query(models.Route).count() == 1
