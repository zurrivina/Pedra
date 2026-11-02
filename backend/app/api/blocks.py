import json
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import crud, model_files, models, schemas
from ..database import get_db
from .auth import get_current_admin

router = APIRouter()


def _block_out(db_block: models.Block) -> schemas.Block:
    """Block plus its transform from metadata.json (None if absent or unreadable)."""
    out = schemas.Block.model_validate(db_block)
    try:
        data = json.loads(model_files.block_file(db_block.model_path, "metadata.json").read_text())
        out.transform = schemas.ModelTransform.model_validate(data["transform"])
    except (ValueError, OSError, KeyError, TypeError, AttributeError):
        pass
    return out


@router.get("/blocks/", response_model=list[schemas.Block])
def read_blocks(skip: int = 0, limit: int = 100, sector_id: Optional[UUID] = None, school_id: Optional[UUID] = None, db: Session = Depends(get_db)):
    query = db.query(models.Block)
    if sector_id:
        query = query.filter(models.Block.sector_id == sector_id)
    if school_id:
        query = query.filter(models.Block.school_id == school_id)
    return [_block_out(b) for b in query.offset(skip).limit(limit).all()]


@router.get("/blocks/{block_id}", response_model=schemas.Block)
def read_block(block_id: UUID, db: Session = Depends(get_db)):
    db_block = db.get(models.Block, block_id)
    if db_block is None:
        raise HTTPException(status_code=404, detail="Block not found")
    return _block_out(db_block)


@router.put("/blocks/{block_id}/transform", response_model=schemas.Block)
def update_block_transform(
    block_id: UUID,
    transform: schemas.ModelTransform,
    db: Session = Depends(get_db),
    current_user: schemas.User = Depends(get_current_admin),
):
    db_block = db.get(models.Block, block_id)
    if db_block is None:
        raise HTTPException(status_code=404, detail="Block not found")
    try:
        path = model_files.block_file(db_block.model_path, "metadata.json")
        meta = {}
        if path.exists():
            meta = json.loads(path.read_text())
            if not isinstance(meta, dict):
                raise ValueError("metadata.json is not an object")
        meta["transform"] = transform.model_dump(mode="json")
        path.parent.mkdir(parents=True, exist_ok=True)
        model_files.write_json_atomic(path, meta)
    except ValueError as e:  # bad block path or unparsable metadata.json
        raise HTTPException(status_code=400, detail=str(e))
    return _block_out(db_block)


@router.post("/blocks/", response_model=schemas.Block)
def create_block(
    block: schemas.BlockCreate,
    db: Session = Depends(get_db),
    current_user: schemas.User = Depends(get_current_admin),
):
    sector = db.get(models.Sector, block.sector_id)
    if sector is None:
        raise HTTPException(status_code=404, detail="Sector not found")
    data = block.model_dump()
    data["sector_name"] = sector.name
    data["school_id"] = sector.school_id
    data["school_name"] = sector.school_name
    try:
        db_block = crud.create_block(db=db, block=data)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Block already exists in this sector")
    return db_block


@router.get("/blocks/{block_id}/routes", response_model=list[schemas.Route])
def read_block_routes(block_id: UUID, db: Session = Depends(get_db)):
    return db.query(models.Route).filter(models.Route.block_id == block_id).all()
