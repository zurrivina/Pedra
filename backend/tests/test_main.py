def test_root(client):
    response = client.get("/")
    assert response.status_code == 200
    assert response.json() == {"message": "Welcome to Pedra Backend"}


def test_health(client):
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_health_db_down(client):
    from app.database import get_db
    from app.main import app

    class Broken:
        def execute(self, *_):
            raise RuntimeError("db gone")

    app.dependency_overrides[get_db] = lambda: Broken()
    try:
        response = client.get("/api/v1/health")
    finally:
        app.dependency_overrides.pop(get_db, None)
    assert response.status_code == 503


def test_backup_endpoint_admin_only(client, admin_headers, monkeypatch, tmp_path):
    monkeypatch.setenv("BACKUP_DIR", str(tmp_path / "bk"))
    assert client.post("/api/v1/admin/backup").status_code == 401
    response = client.post("/api/v1/admin/backup", headers=admin_headers)
    assert response.status_code == 200
    assert (tmp_path / "bk").is_dir() and len(list((tmp_path / "bk").iterdir())) == 1
