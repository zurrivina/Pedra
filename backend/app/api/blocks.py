from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import crud, models, schemas
from ..database import get_db
from .auth import get_current_admin

router = APIRouter()


@router.get("/blocks/", response_model=list[schemas.Block])
def read_blocks(skip: int = 0, limit: int = 100, sector_id: Optional[UUID] = None, school_id: Optional[UUID] = None, db: Session = Depends(get_db)):
    query = db.query(models.Block)
    if sector_id:
        query = query.filter(models.Block.sector_id == sector_id)
    if school_id:
        query = query.filter(models.Block.school_id == school_id)
    return query.offset(skip).limit(limit).all()


@router.get("/blocks/{block_id}", response_model=schemas.Block)
def read_block(block_id: UUID, db: Session = Depends(get_db)):
    db_block = crud.get_block_by_id(db, block_id=block_id)
    if db_block is None:
        raise HTTPException(status_code=404, detail="Block not found")
    return db_block


@router.post("/blocks/", response_model=schemas.Block)
def create_block(
    block: schemas.BlockCreate,
    db: Session = Depends(get_db),
    current_user: schemas.User = Depends(get_current_admin),
):
    sector = crud.get_sector_by_id(db, sector_id=block.sector_id)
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
