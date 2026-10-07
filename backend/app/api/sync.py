import json
import logging
import os
from pathlib import Path
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .. import crud, schemas
from ..database import get_db
from ..sync_service import FileSyncService
from .auth import get_current_user

logger = logging.getLogger(__name__)

router = APIRouter()

# app/api/sync.py -> parents[3] is the repo root (parents[2] would be backend/)
ROOT_DIR = Path(__file__).resolve().parents[3]
UPLOADS_DIR = Path(os.getenv("UPLOADS_DIR", str(ROOT_DIR / "3dmodels"))).resolve()


@router.post("/sync/import")
def import_filesystem_entities(db: Session = Depends(get_db), current_user: schemas.User = Depends(get_current_user)):
    """Import filesystem entities from 3dmodels directory structure."""
    try:
        sync_service = FileSyncService(str(UPLOADS_DIR))
        stats = sync_service.scan_and_sync(db)
        db.commit()
    except Exception:
        db.rollback()
        logger.exception("Sync import failed")
        raise HTTPException(status_code=500, detail="Sync import failed")

    return {
        "status": "ok",
        "uploads_dir": str(UPLOADS_DIR),
        "imported": stats,
        "message": (
            f"Imported {stats['schools']} new schools, {stats['sectors']} new sectors, "
            f"{stats['blocks']} new blocks, and {stats['routes']} new routes"
        ),
    }


@router.get("/blocks/{block_id}/metadata")
def get_block_metadata(block_id: UUID, db: Session = Depends(get_db)):
    block = crud.get_block_by_id(db, block_id=block_id)
    if not block:
        raise HTTPException(status_code=404, detail="Block not found")

    sector = crud.get_sector_by_id(db, sector_id=block.sector_id)
    school = crud.get_school_by_id(db, school_id=block.school_id)
    if not sector or not school:
        raise HTTPException(status_code=404, detail="Parent entity not found")

    def name_to_dir(name: str) -> str:
        return name.lower().replace(" ", "_")

    block_dir = UPLOADS_DIR / name_to_dir(school.name) / name_to_dir(sector.name) / name_to_dir(block.name)
    metadata_path = (block_dir / "metadata.json").resolve()

    # Names are user input (POST /schools etc.): refuse anything that
    # resolves outside the uploads root instead of reading arbitrary files.
    if not metadata_path.is_relative_to(UPLOADS_DIR) or not metadata_path.exists():
        raise HTTPException(status_code=404, detail="Block metadata.json not found")

    with metadata_path.open("r", encoding="utf-8") as f:
        return json.load(f)


@router.get("/blocks/{block_id}/model")
def get_block_model(block_id: UUID, db: Session = Depends(get_db)):
    """Resolve the block's .glb filename — the browser cannot list a directory."""
    block = crud.get_block_by_id(db, block_id=block_id)
    if not block:
        raise HTTPException(status_code=404, detail="Block not found")

    # model_path is user input (POST /blocks/): refuse anything that resolves
    # outside the uploads root, same rule as get_block_metadata above.
    block_dir = (UPLOADS_DIR / block.model_path).resolve() if block.model_path else None
    if block_dir is None or not block_dir.is_relative_to(UPLOADS_DIR):
        raise HTTPException(status_code=404, detail="Block has no 3D model")

    glb = min(block_dir.glob("*.glb"), default=None)
    if glb is None:
        # Blocks exported as 3D Tiles keep the model at the root tile.
        root_tile = block_dir / "tiles" / "0" / "0" / "0" / "0.glb"
        glb = root_tile if root_tile.is_file() else None
    if glb is None:
        raise HTTPException(status_code=404, detail="Block has no 3D model")
    return {"url": f"/static/3dmodels/{glb.relative_to(UPLOADS_DIR).as_posix()}"}
