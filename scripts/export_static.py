"""Export the public read API as static JSON for the Cloudflare Pages demo (docs/demo-deploy.md).

Files mirror the API paths (`/blocks/{id}/routes` -> `blocks/{id}/routes.json`), read by the
frontend when built with VITE_DATA_URL. Usage: cd backend && poetry run python ../scripts/export_static.py <outdir>
"""
import json
import os
import shutil
import sys
import tempfile
from pathlib import Path

out = Path(sys.argv[1]).resolve()
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
# Fresh throwaway DB: the export holds the catalog only, never users.
os.environ["DATABASE_URL"] = f"duckdb:///{tempfile.mkdtemp()}/demo.duckdb"
os.environ.setdefault("SECRET_KEY", "unused")

from fastapi.testclient import TestClient  # noqa: E402  (app modules read env at import)

from app.database import MODELS_DIR, SessionLocal  # noqa: E402
from app.main import app  # noqa: E402
from app.sync_service import FileSyncService  # noqa: E402


def save(rel: str, data) -> None:
    path = out / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data))


with TestClient(app) as client:  # runs lifespan, which creates the tables
    with SessionLocal() as db:
        FileSyncService(str(MODELS_DIR)).scan_and_sync(db)
        db.commit()

    def get(path: str):
        resp = client.get(f"/api/v1{path}")
        resp.raise_for_status()
        return resp.json()

    for name in ("schools", "sectors", "blocks"):
        save(f"{name}.json", get(f"/{name}/"))
    for block in get("/blocks/"):
        save(f"blocks/{block['id']}/routes.json", get(f"/blocks/{block['id']}/routes"))
        resp = client.get(f"/api/v1/blocks/{block['id']}/model")
        if resp.status_code != 200:
            continue
        rel = resp.json()["url"].removeprefix("/static/")  # 3dmodels/<school>/<sector>/<block>/...
        (out / rel).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(MODELS_DIR / rel.removeprefix("3dmodels/"), out / rel)
        save(f"blocks/{block['id']}/model.json", {"url": rel})

print(f"Exported to {out}")
