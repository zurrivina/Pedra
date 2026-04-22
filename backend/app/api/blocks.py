from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from uuid import UUID
from .. import crud, models, schemas
from ..database import get_db

router = APIRouter()


@router.get("/blocks/", response_model=list[schemas.Block])
def read_blocks(skip: int = 0, limit: int = 100, sector_id: UUID = None, school_id: UUID = None, db: Session = Depends(get_db)):
    query = db.query(models.Block)
    if sector_id:
        query = query.filter(models.Block.sector_id == sector_id)
    if school_id:
        query = query.filter(models.Block.school_id == school_id)
    blocks = query.offset(skip).limit(limit).all()
    return blocks


@router.get("/blocks/{block_id}", response_model=schemas.Block)
def read_block(block_id: UUID, db: Session = Depends(get_db)):
    db_block = crud.get_block_by_id(db, block_id=block_id)
    if db_block is None:
        raise HTTPException(status_code=404, detail="Block not found")
    return db_block


@router.post("/blocks/", response_model=schemas.Block)
def create_block(block: schemas.Block, db: Session = Depends(get_db)):
    return crud.create_block(db=db, block=block)