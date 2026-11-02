import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .. import models, schemas
from ..database import MODELS_BASE_URL, MODELS_DIR, get_db
from ..sync_service import FileSyncService
from .auth import get_current_admin

logger = logging.getLogger(__name__)

router = APIRouter()


@router.post("/sync/import")
def import_filesystem_entities(db: Session = Depends(get_db), current_user: schemas.User = Depends(get_current_admin)):
    """Import filesystem entities from 3dmodels directory structure."""
    try:
        sync_service = FileSyncService(str(MODELS_DIR))
        stats = sync_service.scan_and_sync(db)
        db.commit()
    except Exception:
        db.rollback()
        logger.exception("Sync import failed")
        raise HTTPException(status_code=500, detail="Sync import failed")

    return {
        "status": "ok",
        "uploads_dir": str(MODELS_DIR),
        "imported": stats,
        "message": (
            f"Imported {stats['schools']} new schools, {stats['sectors']} new sectors, "
            f"{stats['blocks']} new blocks, and {stats['routes']} new routes"
        ),
    }


@router.get("/blocks/{block_id}/model")
def get_block_model(block_id: UUID, db: Session = Depends(get_db)):
    """Resolve the block's .glb filename — the browser cannot list a directory."""
    block = db.get(models.Block, block_id)
    if not block:
        raise HTTPException(status_code=404, detail="Block not found")

    # model_path is user input (POST /blocks/): refuse anything that resolves
    # outside the uploads root.
    block_dir = (MODELS_DIR / block.model_path).resolve() if block.model_path else None
    if block_dir is None or not block_dir.is_relative_to(MODELS_DIR):
        raise HTTPException(status_code=404, detail="Block has no 3D model")
    if MODELS_BASE_URL:
        # No local tree to inspect: the bucket only holds the optimized copy.
        return {"url": f"{MODELS_BASE_URL}/{block_dir.relative_to(MODELS_DIR).as_posix()}/model.opt.glb"}

    # model.opt.glb is the compressed copy (see AGENTS.md asset pipeline).
    opt = block_dir / "model.opt.glb"
    glb = opt if opt.is_file() else min(block_dir.glob("*.glb"), default=None)
    if glb is None:
        # Blocks exported as 3D Tiles keep the model at the root tile.
        root_tile = block_dir / "tiles" / "0" / "0" / "0" / "0.glb"
        glb = root_tile if root_tile.is_file() else None
    if glb is None:
        raise HTTPException(status_code=404, detail="Block has no 3D model")
    return {"url": f"/static/3dmodels/{glb.relative_to(MODELS_DIR).as_posix()}"}
