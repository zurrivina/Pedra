import json

import pytest

from app import database, models
from app.sync_service import FileSyncService
from tests.conftest import _auth_headers

POS = [{"lat": 43.32, "lon": -8.9, "height": 87.5}, {"lat": 43.33, "lon": -8.91, "height": 90.0}]


@pytest.fixture()
def block(db_session, tmp_path, monkeypatch):
    monkeypatch.setattr(database, "MODELS_DIR", tmp_path.resolve())
    d = tmp_path / "school" / "sector" / "block"
    d.mkdir(parents=True)
    (d / "problems.json").write_text(json.dumps([
        {"nombre": "Old", "grade": "5a", "lenght": 3.0, "extra": "keep", "positions": []},
        {"name": "Other", "grade": "6a", "positions": []},
    ]))
    FileSyncService(str(tmp_path)).scan_and_sync(db_session)
    db_session.commit()
    return db_session.query(models.Block).one()


def _file(block):
    return json.loads((database.MODELS_DIR / block.model_path / "problems.json").read_text())


def _snapshot(db):
    db.expire_all()
    return sorted(
        (r.name, r.grade, r.grade_ss, r.length, r.height, r.geometry)
        for r in db.query(models.Route)
    )


def _assert_sync_noop(db, block):
    before = _snapshot(db)
    stats = FileSyncService(str(database.MODELS_DIR)).scan_and_sync(db)
    db.commit()
    assert stats["routes"] == 0
    assert _snapshot(db) == before


def test_round_trip(client, db_session, admin_headers, block):
    r = client.post(f"/api/v1/blocks/{block.id}/routes", headers=admin_headers, json={
        "name": "New", "grade": "7a", "length": 5.0, "height": 4.0, "positions": POS,
    })
    assert r.status_code == 201
    new_id = r.json()["id"]
    assert r.json()["geometry"] == "LINESTRINGZ(-8.9 43.32 87.5, -8.91 43.33 90.0)"
    assert _file(block)[-1]["positions"] == POS
    _assert_sync_noop(db_session, block)

    r = client.patch(f"/api/v1/routes/{new_id}", headers=admin_headers,
                     json={"grade": "7b", "name": "Renamed"})
    assert r.status_code == 200 and r.json()["name"] == "Renamed"
    assert [e.get("name") or e.get("nombre") for e in _file(block)] == ["Old", "Other", "Renamed"]
    assert _file(block)[-1]["grade"] == "7b"
    _assert_sync_noop(db_session, block)

    assert client.delete(f"/api/v1/routes/{new_id}", headers=admin_headers).status_code == 204
    assert [e.get("name") or e.get("nombre") for e in _file(block)] == ["Old", "Other"]
    assert db_session.query(models.Route).count() == 2
    _assert_sync_noop(db_session, block)


def test_patch_legacy_entry_keeps_unknown_keys(client, db_session, admin_headers, block):
    old = db_session.query(models.Route).filter_by(name="Old").one()
    r = client.patch(f"/api/v1/routes/{old.id}", headers=admin_headers, json={"name": "Fresh"})
    assert r.status_code == 200
    entry = _file(block)[0]
    assert entry["name"] == "Fresh" and "nombre" not in entry
    assert entry["length"] == 3.0 and "lenght" not in entry
    assert entry["extra"] == "keep"
    _assert_sync_noop(db_session, block)


def test_create_when_file_missing(client, db_session, admin_headers, block):
    (database.MODELS_DIR / block.model_path / "problems.json").unlink()
    r = client.post(f"/api/v1/blocks/{block.id}/routes", headers=admin_headers, json={"name": "A"})
    assert r.status_code == 201
    assert [e["name"] for e in _file(block)] == ["A"]


def test_duplicate_409(client, admin_headers, block, db_session):
    url = f"/api/v1/blocks/{block.id}/routes"
    assert client.post(url, headers=admin_headers, json={"name": "Other"}).status_code == 409
    other = db_session.query(models.Route).filter_by(name="Other").one()
    r = client.patch(f"/api/v1/routes/{other.id}", headers=admin_headers, json={"name": "Old"})
    assert r.status_code == 409


def test_auth(client, block, db_session, admin_headers):
    url = f"/api/v1/blocks/{block.id}/routes"
    assert client.post(url, json={"name": "X"}).status_code == 401
    user = _auth_headers(client, name="plain")
    assert client.post(url, headers=user, json={"name": "X"}).status_code == 403
    rid = db_session.query(models.Route).first().id
    assert client.patch(f"/api/v1/routes/{rid}", headers=user, json={}).status_code == 403
    assert client.delete(f"/api/v1/routes/{rid}", headers=user).status_code == 403


def test_not_found_and_invalid(client, admin_headers, block):
    zero = "00000000-0000-0000-0000-000000000000"
    assert client.post(f"/api/v1/blocks/{zero}/routes", headers=admin_headers, json={"name": "X"}).status_code == 404
    assert client.patch(f"/api/v1/routes/{zero}", headers=admin_headers, json={}).status_code == 404
    assert client.delete(f"/api/v1/routes/{zero}", headers=admin_headers).status_code == 404
    url = f"/api/v1/blocks/{block.id}/routes"
    assert client.post(url, headers=admin_headers, json={"name": ""}).status_code == 422
    assert client.post(url, headers=admin_headers, json={"name": "X", "positions": [{"lat": 1}]}).status_code == 422


def test_path_traversal_rejected(client, db_session, admin_headers, block):
    block.model_path = "../../etc"
    db_session.commit()
    r = client.post(f"/api/v1/blocks/{block.id}/routes", headers=admin_headers, json={"name": "X"})
    assert r.status_code == 400
    rid = db_session.query(models.Route).first().id
    assert client.delete(f"/api/v1/routes/{rid}", headers=admin_headers).status_code == 400
