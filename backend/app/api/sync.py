import json
import os
from pathlib import Path
from typing import Dict

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .. import crud, schemas
from ..database import get_db
from ..sync_service import FileSyncService

router = APIRouter()

UPLOADS_DIR = Path(os.getenv("UPLOADS_DIR", "./3dmodels")).resolve()


@router.post("/sync/import")
def import_filesystem_entities(db: Session = Depends(get_db)):
    """Import filesystem entities from 3dmodels directory structure"""
    try:
        sync_service = FileSyncService(str(UPLOADS_DIR))
        stats = sync_service.scan_and_sync(db)

        return {
            "status": "ok",
            "uploads_dir": str(UPLOADS_DIR),
            "imported": stats,
            "message": f"Successfully imported {stats['schools']} schools, {stats['sectors']} sectors, {stats['blocks']} blocks, and {stats['routes']} routes"
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Sync failed: {str(e)}")


# Legacy endpoint for backward compatibility
def _load_metadata_file(path: Path) -> Dict:
    if not path.exists():
        return {}
    try:
        with path.open("r", encoding="utf-8") as f:
            return json.load(f)
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=400, detail=f"Invalid JSON in metadata file {path}: {exc}")


@router.post("/sync/import-legacy")
def import_filesystem_entities_legacy(db: Session = Depends(get_db)):
    """Legacy import method - kept for compatibility"""
    if not UPLOADS_DIR.exists() or not UPLOADS_DIR.is_dir():
        raise HTTPException(status_code=404, detail=f"Uploads directory not found: {UPLOADS_DIR}")

    imported = {"schools": 0, "sectors": 0, "blocks": 0}

    for school_dir in sorted(UPLOADS_DIR.iterdir()):
        if not school_dir.is_dir():
            continue

        school_id = school_dir.name
        school_meta = _load_metadata_file(school_dir / "metadata.json")

        school_record = crud.get_school(db, school_id)
        if not school_record:
            school_payload = schemas.SchoolCreate(
                id=school_id,
                name=school_meta.get("name", school_id),
                lat=school_meta.get("lat"),
                lng=school_meta.get("lng"),
                geometry=None,
            )
            crud.create_school(db=db, school=school_payload)
            imported["schools"] += 1

        for sector_dir in sorted(school_dir.iterdir()):
            if not sector_dir.is_dir():
                continue

            sector_id = sector_dir.name
            sector_meta = _load_metadata_file(sector_dir / "metadata.json")

            sector_record = crud.get_sector(db, sector_id)
            if not sector_record:
                sector_payload = schemas.SectorCreate(
                    id=sector_id,
                    school_id=school_id,
                    name=sector_meta.get("name", sector_id),
                    lat=sector_meta.get("lat"),
                    lng=sector_meta.get("lng"),
                    geometry=None,
                )
                crud.create_sector(db=db, sector=sector_payload)
                imported["sectors"] += 1

            for block_dir in sorted(sector_dir.iterdir()):
                if not block_dir.is_dir():
                    continue

                block_id = block_dir.name
                block_meta = _load_metadata_file(block_dir / "metadata.json")

                block_record = crud.get_block(db, block_id)
                if not block_record:
                    model_file = block_dir / "model.glb"
                    block_payload = schemas.BlockCreate(
                        id=block_id,
                        sector_id=sector_id,
                        school_id=school_id,
                        name=block_meta.get("name", block_id),
                        lat=block_meta.get("lat"),
                        lng=block_meta.get("lng"),
                        geometry=None,
                        model_path=str(model_file.resolve()) if model_file.exists() else None,
                    )
                    crud.create_block(db=db, block=block_payload)
                    imported["blocks"] += 1

    return {
        "status": "ok",
        "uploads_dir": str(UPLOADS_DIR),
        "imported": imported,
    }


@router.get("/blocks/{block_id}/metadata")
def get_block_metadata(block_id: str, db: Session = Depends(get_db)):
    block = crud.get_block(db, block_id=block_id)
    if not block:
        raise HTTPException(status_code=404, detail="Block not found")

    block_dir = UPLOADS_DIR / block.school_id / block.sector_id / block.id
    metadata_path = block_dir / "metadata.json"
    if not metadata_path.exists():
        raise HTTPException(status_code=404, detail="Block metadata.json not found")

    with metadata_path.open("r", encoding="utf-8") as f:
        return json.load(f)
