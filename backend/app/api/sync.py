import json
import os
from pathlib import Path
from typing import Dict
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .. import crud, schemas
from ..database import get_db
from ..sync_service import FileSyncService

router = APIRouter()

UPLOADS_DIR = Path(os.getenv("UPLOADS_DIR", "../3dmodels")).resolve()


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


@router.post("/sync/import-legacy")
def import_filesystem_entities_legacy(db: Session = Depends(get_db)):
    """Legacy import method - kept for compatibility"""
    if not UPLOADS_DIR.exists() or not UPLOADS_DIR.is_dir():
        raise HTTPException(status_code=404, detail=f"Uploads directory not found: {UPLOADS_DIR}")

    imported = {"schools": 0, "sectors": 0, "blocks": 0}

    for school_dir in sorted(UPLOADS_DIR.iterdir()):
        if not school_dir.is_dir():
            continue

        school_name = school_dir.name

        school_record = crud.get_school_by_name(db, school_name)
        if not school_record:
            school_payload = schemas.School(
                id=uuid4(),
                name=school_name,
                geometry=None,
            )
            crud.create_school(db=db, school=school_payload)
            imported["schools"] += 1

            school_id   = school_payload.id
            school_name = school_payload.name
        else:
            school_id   = school_record.id
            school_name = school_record.name

        for sector_dir in sorted(school_dir.iterdir()):
            if not sector_dir.is_dir():
                continue

            sector_name = sector_dir.name

            sector_record = crud.get_sector_by_name(db, sector_name, school_id=school_id)
            if not sector_record:
                sector_payload = schemas.Sector(
                    id=uuid4(),
                    school_id=school_id,
                    school_name=school_name,
                    name=sector_name,
                    geometry=None,
                )
                crud.create_sector(db=db, sector=sector_payload)
                imported["sectors"] += 1
                sector_id   = sector_payload.id
                sector_name = sector_payload.name
            else:
                sector_id   = sector_record.id
                sector_name = sector_record.name

            for block_dir in sorted(sector_dir.iterdir()):
                if not block_dir.is_dir():
                    continue

                block_name = block_dir.name

                block_record = crud.get_block_by_name(db, block_name, sector_id=sector_id)
                if not block_record:
                    block_payload = schemas.Block(
                        id=uuid4(),
                        sector_id=sector_id,
                        sector_name=sector_name,
                        school_id=school_id,
                        school_name=school_name,
                        name=block_name,
                        geometry=None,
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
    block = crud.get_block_by_id(db, block_id=block_id)
    if not block:
        raise HTTPException(status_code=404, detail="Block not found")

    block_dir = UPLOADS_DIR / block.school_id / block.sector_id / block.id
    metadata_path = block_dir / "metadata.json"
    if not metadata_path.exists():
        raise HTTPException(status_code=404, detail="Block metadata.json not found")

    with metadata_path.open("r", encoding="utf-8") as f:
        return json.load(f)
