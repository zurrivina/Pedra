import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app import models
from app.database import get_db
from app.main import app
from app.sync_service import FileSyncService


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


def test_sync_import_requires_auth(client):
    resp = client.post("/api/v1/sync/import")
    assert resp.status_code == 401


def test_create_endpoints_require_auth(client):
    assert client.post("/api/v1/schools/", json={"name": "X"}).status_code == 401
    assert client.post("/api/v1/sectors/", json={"name": "X"}).status_code == 401
    assert client.post("/api/v1/blocks/", json={"name": "X"}).status_code == 401


# --- create endpoints: no client-supplied id, 409 on duplicates ---

def test_create_school_without_client_id(client, admin_headers):
    resp = client.post("/api/v1/schools/", json={"name": "New School"}, headers=admin_headers)
    assert resp.status_code == 200
    body = resp.json()
    assert body["name"] == "New School"
    assert body["id"]

    got = client.get(f"/api/v1/schools/{body['id']}")
    assert got.status_code == 200


def test_create_school_duplicate_name_conflict(client, admin_headers):
    headers = admin_headers
    client.post("/api/v1/schools/", json={"name": "Dup School"}, headers=headers)
    resp = client.post("/api/v1/schools/", json={"name": "Dup School"}, headers=headers)
    assert resp.status_code == 409


def test_create_sector_and_block_fill_parent_names(client, admin_headers):
    headers = admin_headers
    school = client.post("/api/v1/schools/", json={"name": "S1"}, headers=headers).json()

    sector = client.post("/api/v1/sectors/", json={"name": "Sec1", "school_id": school["id"]}, headers=headers)
    assert sector.status_code == 200
    assert sector.json()["school_name"] == "S1"

    block = client.post("/api/v1/blocks/", json={"name": "B1", "sector_id": sector.json()["id"]}, headers=headers)
    assert block.status_code == 200
    assert block.json()["sector_name"] == "Sec1"
    assert block.json()["school_name"] == "S1"

    missing = client.post("/api/v1/sectors/", json={"name": "Orphan", "school_id": school["id"][:-1]}, headers=headers)
    assert missing.status_code in (404, 422)


# --- metadata endpoint: path traversal must be blocked ---

def test_metadata_endpoint_blocks_path_traversal(client, admin_headers):
    from app.api.sync import MODELS_DIR

    victim = Path(MODELS_DIR).parent / "secret" / "leaked_block"
    victim.mkdir(parents=True, exist_ok=True)
    (victim / "metadata.json").write_text(json.dumps({"leaked": True}))

    headers = admin_headers
    school = client.post("/api/v1/schools/", json={"name": ".."}, headers=headers).json()
    sector = client.post("/api/v1/sectors/", json={"name": "secret", "school_id": school["id"]}, headers=headers).json()
    block = client.post("/api/v1/blocks/", json={"name": "leaked block", "sector_id": sector["id"]}, headers=headers).json()

    resp = client.get(f"/api/v1/blocks/{block['id']}/metadata")
    assert resp.status_code == 404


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


def test_block_model_endpoint_blocks_path_traversal(client, admin_headers, tmp_path):
    headers = admin_headers
    school = client.post("/api/v1/schools/", json={"name": "S1"}, headers=headers).json()
    sector = client.post("/api/v1/sectors/", json={"name": "Sec1", "school_id": school["id"]}, headers=headers).json()
    block = client.post("/api/v1/blocks/", json={
        "name": "B1", "sector_id": sector["id"], "model_path": "../..",
    }, headers=headers).json()

    resp = client.get(f"/api/v1/blocks/{block['id']}/model")
    assert resp.status_code == 404
    assert resp.json()["detail"] == "Block has no 3D model"


# --- default MODELS_DIR resolves to the repo's 3dmodels/ ---

def test_default_uploads_dir_points_at_repo_3dmodels():
    """Regression: sync.py lives in app/api/, so parents[2] is backend/, not the repo root."""
    import os
    import subprocess
    import sys
    from pathlib import Path

    backend_dir = Path(__file__).resolve().parents[1]
    env = {k: v for k, v in os.environ.items() if k != "MODELS_DIR"}
    result = subprocess.run(
        [sys.executable, "-c",
         "from app.api.sync import MODELS_DIR; "
         "import sys; "
         "print(MODELS_DIR); "
         "sys.exit(0 if MODELS_DIR.name == '3dmodels' "
         "and not str(MODELS_DIR).endswith('backend/3dmodels') else 1)"],
        env=env, cwd=backend_dir, capture_output=True, text=True,
    )
    assert result.returncode == 0, f"{result.stdout}\n{result.stderr}"


def test_sync_import_scans_models_dir(client, admin_headers, tmp_path, monkeypatch):
    monkeypatch.setattr("app.api.sync.MODELS_DIR", tmp_path.resolve())
    school = tmp_path / "envschool"
    school.mkdir()
    (school / "problems.json").write_text(json.dumps([
        {"name": "R1", "grade": "6a", "height": 4.0, "positions": [[40.0, -3.0, 100.0]]}
    ]))
    resp = client.post("/api/v1/sync/import", headers=admin_headers)
    assert resp.status_code == 200
    assert resp.json()["uploads_dir"] == str(tmp_path.resolve())
    assert resp.json()["imported"]["schools"] == 1


# --- admin role ---

def test_non_admin_gets_403_on_writes(client):
    headers = _auth_headers(client)
    for url in ("/api/v1/schools/", "/api/v1/sectors/", "/api/v1/blocks/"):
        resp = client.post(url, json={"name": "X"}, headers=headers)
        assert resp.status_code == 403
        assert resp.json()["detail"] == "Admin privileges required"
    assert client.post("/api/v1/sync/import", headers=headers).status_code == 403


def test_admin_can_create_school(client, admin_headers):
    assert client.post("/api/v1/schools/", json={"name": "Adm"}, headers=admin_headers).status_code == 200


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
