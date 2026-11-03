import json
from pathlib import Path

import pytest
from sqlalchemy.orm import sessionmaker

from app import models
from app.database import ROOT_DIR
from app.sync_service import FileSyncService
from tests.conftest import _auth_headers


# --- auth (previously untested) ---

def test_register_login_flow(client):
    resp = client.post("/api/v1/auth/register", json={
        "username": "alice", "email": "alice@example.com", "password": "pw123456",
    })
    assert resp.status_code == 200
    assert resp.json()["username"] == "alice"

    dup = client.post("/api/v1/auth/register", json={
        "username": "alice", "email": "other@example.com", "password": "pw123456",
    })
    assert dup.status_code == 400

    bad = client.post("/api/v1/auth/token", data={"username": "alice", "password": "wrong"})
    assert bad.status_code == 401

    ok = client.post("/api/v1/auth/token", data={"username": "alice", "password": "pw123456"})
    assert ok.status_code == 200
    assert "access_token" in ok.json()


# --- block routes endpoint (replaces the old no-op test) ---

def test_block_routes_endpoint_returns_synced_routes(client, db_session, tmp_path):
    block_dir = tmp_path / "school" / "sector" / "block"
    block_dir.mkdir(parents=True)
    (block_dir / "problems.json").write_text(json.dumps([
        {"name": "R1", "grade": "6a", "height": 4.0, "positions": [[40.0, -3.0, 100.0]]}
    ]))
    FileSyncService(base_path=str(tmp_path)).scan_and_sync(db_session)
    db_session.commit()

    block = db_session.query(models.Block).first()
    resp = client.get(f"/api/v1/blocks/{block.id}/routes")
    assert resp.status_code == 200
    routes = resp.json()
    assert len(routes) == 1
    assert routes[0]["name"] == "R1"
    assert routes[0]["block_name"] == "Block"


# --- block model endpoint: the browser cannot list a directory, so the
# --- backend must resolve the .glb filename ---

def test_block_model_endpoint_returns_glb_url(client, db_session, tmp_path, monkeypatch):
    monkeypatch.setattr("app.api.sync.MODELS_DIR", tmp_path.resolve())
    block_dir = tmp_path / "school" / "sector" / "block"
    block_dir.mkdir(parents=True)
    (block_dir / "problems.json").write_text(json.dumps([
        {"name": "R1", "grade": "6a", "height": 4.0, "positions": [[40.0, -3.0, 100.0]]}
    ]))
    (block_dir / "model.glb").write_bytes(b"glTF")
    FileSyncService(base_path=str(tmp_path)).scan_and_sync(db_session)
    db_session.commit()

    block = db_session.query(models.Block).first()
    resp = client.get(f"/api/v1/blocks/{block.id}/model")
    assert resp.status_code == 200
    assert resp.json()["url"] == "/static/3dmodels/school/sector/block/model.glb"


def test_block_model_endpoint_prefers_optimized_glb(client, db_session, tmp_path, monkeypatch):
    monkeypatch.setattr("app.api.sync.MODELS_DIR", tmp_path.resolve())
    block_dir = tmp_path / "school" / "sector" / "block"
    block_dir.mkdir(parents=True)
    (block_dir / "problems.json").write_text(json.dumps([
        {"name": "R1", "grade": "6a", "height": 4.0, "positions": [[40.0, -3.0, 100.0]]}
    ]))
    (block_dir / "model.glb").write_bytes(b"glTF")
    (block_dir / "model.opt.glb").write_bytes(b"glTF")
    FileSyncService(base_path=str(tmp_path)).scan_and_sync(db_session)
    db_session.commit()

    block = db_session.query(models.Block).first()
    resp = client.get(f"/api/v1/blocks/{block.id}/model")
    assert resp.json()["url"] == "/static/3dmodels/school/sector/block/model.opt.glb"
    (block_dir / "model.opt.glb").unlink()  # fallback to model.glb
    resp = client.get(f"/api/v1/blocks/{block.id}/model")
    assert resp.json()["url"] == "/static/3dmodels/school/sector/block/model.glb"


def test_block_model_endpoint_falls_back_to_root_tile(client, db_session, tmp_path, monkeypatch):
    """Blocks exported as 3D Tiles keep the model at tiles/0/0/0/0.glb."""
    monkeypatch.setattr("app.api.sync.MODELS_DIR", tmp_path.resolve())
    block_dir = tmp_path / "school" / "sector" / "block"
    tile = block_dir / "tiles" / "0" / "0" / "0" / "0.glb"
    tile.parent.mkdir(parents=True)
    tile.write_bytes(b"glTF")
    (block_dir / "problems.json").write_text(json.dumps([]))
    FileSyncService(base_path=str(tmp_path)).scan_and_sync(db_session)
    db_session.commit()

    block = db_session.query(models.Block).first()
    resp = client.get(f"/api/v1/blocks/{block.id}/model")
    assert resp.status_code == 200
    assert resp.json()["url"] == "/static/3dmodels/school/sector/block/tiles/0/0/0/0.glb"


def test_block_model_endpoint_404_when_block_has_no_glb(client, db_session, tmp_path, monkeypatch):
    monkeypatch.setattr("app.api.sync.MODELS_DIR", tmp_path.resolve())
    block_dir = tmp_path / "school" / "sector" / "block"
    block_dir.mkdir(parents=True)
    (block_dir / "problems.json").write_text(json.dumps([]))
    FileSyncService(base_path=str(tmp_path)).scan_and_sync(db_session)
    db_session.commit()

    block = db_session.query(models.Block).first()
    resp = client.get(f"/api/v1/blocks/{block.id}/model")
    assert resp.status_code == 404
    assert resp.json()["detail"] == "Block has no 3D model"


def test_block_model_endpoint_blocks_path_traversal(client, db_session, tmp_path):
    block_dir = tmp_path / "school" / "sector" / "block"
    block_dir.mkdir(parents=True)
    (block_dir / "problems.json").write_text(json.dumps([]))
    FileSyncService(base_path=str(tmp_path)).scan_and_sync(db_session)
    block = db_session.query(models.Block).first()
    block.model_path = "../.."
    db_session.commit()

    resp = client.get(f"/api/v1/blocks/{block.id}/model")
    assert resp.status_code == 404
    assert resp.json()["detail"] == "Block has no 3D model"


# --- default MODELS_DIR resolves to the repo's 3dmodels/ ---

def test_default_uploads_dir_points_at_repo_3dmodels():
    """Regression: database.py lives in app/, so parents[2] is the repo root, not backend/."""
    assert (ROOT_DIR / "backend").is_dir()
    assert ROOT_DIR == Path(__file__).resolve().parents[2]


def test_sync_import_scans_models_dir(client, admin_headers, tmp_path, monkeypatch):
    monkeypatch.setattr("app.api.sync.MODELS_DIR", tmp_path.resolve())
    school = tmp_path / "envschool" / "sector" / "block"
    school.mkdir(parents=True)
    (school / "problems.json").write_text(json.dumps([
        {"name": "R1", "grade": "6a", "height": 4.0, "positions": [[40.0, -3.0, 100.0]]}
    ]))
    resp = client.post("/api/v1/sync/import", headers=admin_headers)
    assert resp.status_code == 200
    assert resp.json()["uploads_dir"] == str(tmp_path.resolve())
    assert resp.json()["imported"]["schools"] == 1
    assert resp.json()["deleted"] == {"routes": 0, "blocks": 0, "sectors": 0, "schools": 0}


def test_sync_import_empty_models_dir_is_400(client, admin_headers, tmp_path, monkeypatch):
    monkeypatch.setattr("app.api.sync.MODELS_DIR", tmp_path.resolve())
    resp = client.post("/api/v1/sync/import", headers=admin_headers)
    assert resp.status_code == 400
    assert "refusing to delete" in resp.json()["detail"]


# --- admin role ---

def test_non_admin_gets_403_on_writes(client):
    headers = _auth_headers(client)
    resp = client.post("/api/v1/sync/import", headers=headers)
    assert resp.status_code == 403
    assert resp.json()["detail"] == "Admin privileges required"


def test_manual_creation_endpoints_removed(client, admin_headers):
    for url in ("/api/v1/schools/", "/api/v1/sectors/", "/api/v1/blocks/"):
        assert client.post(url, json={"name": "X"}, headers=admin_headers).status_code == 405


def test_me_returns_is_admin(client, db_session, admin_headers):
    assert client.get("/api/v1/auth/me", headers=admin_headers).json()["is_admin"] is True
    plain = _auth_headers(client, name="plain")
    assert client.get("/api/v1/auth/me", headers=plain).json()["is_admin"] is False


def test_inactive_user_gets_401(client, db_session):
    headers = _auth_headers(client)
    db_session.query(models.User).filter_by(username="tester").update({"is_active": False})
    db_session.commit()
    assert client.get("/api/v1/auth/me", headers=headers).status_code == 401


def test_register_validates_username_and_password(client):
    def reg(username, password):
        return client.post("/api/v1/auth/register", json={
            "username": username, "email": "v@example.com", "password": password,
        }).status_code
    assert reg("validuser", "short") == 422
    assert reg("ab", "longenough1") == 422
    assert reg("validuser", "a" * 73) == 422
    assert reg("validuser", "é" * 37) == 422  # 74 bytes, 37 chars
    assert reg("validuser", "a" * 72) == 200


def test_cli_make_admin(db_session, monkeypatch, capsys):
    from app import cli
    monkeypatch.setattr(cli, "SessionLocal", sessionmaker(bind=db_session.get_bind()))
    db_session.add(models.User(username="carol", email="c@example.com", hashed_password="x"))
    db_session.commit()
    assert cli.main(["make-admin", "carol"]) == 0
    db_session.expire_all()
    assert db_session.query(models.User).filter_by(username="carol").one().is_admin is True
    assert cli.main(["make-admin", "nobody"]) == 1
