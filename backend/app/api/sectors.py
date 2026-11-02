from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .. import models, schemas
from ..database import get_db

router = APIRouter()


@router.get("/sectors/", response_model=list[schemas.Sector])
def read_sectors(skip: int = 0, limit: int = 100, school_id: Optional[UUID] = None, db: Session = Depends(get_db)):
    query = db.query(models.Sector)
    if school_id:
        return query.filter(models.Sector.school_id == school_id).all()
    return query.offset(skip).limit(limit).all()


@router.get("/sectors/{sector_id}", response_model=schemas.Sector)
def read_sector(sector_id: UUID, db: Session = Depends(get_db)):
    db_sector = db.get(models.Sector, sector_id)
    if db_sector is None:
        raise HTTPException(status_code=404, detail="Sector not found")
    return db_sector
