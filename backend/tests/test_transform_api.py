import json

import pytest

from app import database, models
from app.sync_service import FileSyncService
from tests.conftest import _auth_headers

T = {"translate": [1.5, -2, 3], "rotate": [0, 90, 0], "scale": 1.2}


@pytest.fixture()
def models_dir(tmp_path, monkeypatch):
    root = (tmp_path / "models").resolve()
    root.mkdir()
    monkeypatch.setattr(database, "MODELS_DIR", root)
    return root


@pytest.fixture()
def block(db_session, models_dir):
    d = models_dir / "sch" / "sec" / "blk"
    d.mkdir(parents=True)
    (d / "metadata.json").write_text(json.dumps(
        {"centroid_lat": 43.3, "centroid_lng": -8.9, "crs": "EPSG:25829"}))
    (d / "problems.json").write_text("[]")
    FileSyncService(base_path=str(models_dir)).scan_and_sync(db_session)
    return db_session.query(models.Block).one()


def test_put_get_roundtrip_preserves_metadata(client, admin_headers, block, models_dir):
    r = client.put(f"/api/v1/blocks/{block.id}/transform", json=T, headers=admin_headers)
    assert r.status_code == 200
    assert r.json()["transform"] == T
    assert client.get(f"/api/v1/blocks/{block.id}").json()["transform"] == T
    assert client.get("/api/v1/blocks/").json()[0]["transform"] == T
    meta = json.loads((models_dir / "sch/sec/blk/metadata.json").read_text())
    assert meta["crs"] == "EPSG:25829" and meta["centroid_lat"] == 43.3


def test_no_transform_is_null(client, block):
    assert client.get(f"/api/v1/blocks/{block.id}").json()["transform"] is None


def test_sync_keeps_transform_and_centroid(client, admin_headers, block, db_session, models_dir):
    before = (block.centroid_lat, block.centroid_lng, block.h3_index)
    client.put(f"/api/v1/blocks/{block.id}/transform", json=T, headers=admin_headers)
    FileSyncService(base_path=str(models_dir)).scan_and_sync(db_session)
    db_session.refresh(block)
    assert (block.centroid_lat, block.centroid_lng, block.h3_index) == before
    assert client.get(f"/api/v1/blocks/{block.id}").json()["transform"] == T


def test_put_creates_metadata_if_missing(client, admin_headers, block, models_dir):
    (models_dir / "sch/sec/blk/metadata.json").unlink()
    r = client.put(f"/api/v1/blocks/{block.id}/transform", json=T, headers=admin_headers)
    assert r.status_code == 200
    assert json.loads((models_dir / "sch/sec/blk/metadata.json").read_text()) == {"transform": T}


def test_auth_required(client, block):
    url = f"/api/v1/blocks/{block.id}/transform"
    assert client.put(url, json=T).status_code == 401
    h = _auth_headers(client, name="plain")
    assert client.put(url, json=T, headers=h).status_code == 403


@pytest.mark.parametrize("bad", [
    {**T, "scale": 0}, {**T, "scale": -1}, {**T, "translate": [1, 2]},
    {**T, "rotate": ["a", 0, 0]},
])
def test_invalid_422(client, admin_headers, block, bad):
    assert client.put(f"/api/v1/blocks/{block.id}/transform", json=bad, headers=admin_headers).status_code == 422


def test_non_finite_422(client, admin_headers, block):
    raw = '{"translate":[NaN,0,0],"rotate":[0,0,0],"scale":1}'
    r = client.put(f"/api/v1/blocks/{block.id}/transform", content=raw,
                   headers={**admin_headers, "Content-Type": "application/json"})
    assert r.status_code == 422


def test_unknown_block_404(client, admin_headers):
    r = client.put("/api/v1/blocks/00000000-0000-0000-0000-000000000000/transform", json=T, headers=admin_headers)
    assert r.status_code == 404


def test_escaping_path_400(client, admin_headers, block, db_session):
    block.model_path = "../../etc"
    db_session.commit()
    assert client.put(f"/api/v1/blocks/{block.id}/transform", json=T, headers=admin_headers).status_code == 400
    assert client.get(f"/api/v1/blocks/{block.id}").json()["transform"] is None
