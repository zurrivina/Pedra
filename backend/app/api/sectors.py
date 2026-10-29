from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import crud, schemas
from ..database import get_db
from .auth import get_current_admin

router = APIRouter()


@router.get("/sectors/", response_model=list[schemas.Sector])
def read_sectors(skip: int = 0, limit: int = 100, school_id: Optional[UUID] = None, db: Session = Depends(get_db)):
    if school_id:
        sectors = crud.get_sectors_by_school_id(db, school_id=school_id)
    else:
        sectors = crud.get_sectors(db, skip=skip, limit=limit)
    return sectors


@router.get("/sectors/{sector_id}", response_model=schemas.Sector)
def read_sector(sector_id: UUID, db: Session = Depends(get_db)):
    db_sector = crud.get_sector_by_id(db, sector_id=sector_id)
    if db_sector is None:
        raise HTTPException(status_code=404, detail="Sector not found")
    return db_sector


@router.post("/sectors/", response_model=schemas.Sector)
def create_sector(
    sector: schemas.SectorCreate,
    db: Session = Depends(get_db),
    current_user: schemas.User = Depends(get_current_admin),
):
    school = crud.get_school_by_id(db, school_id=sector.school_id)
    if school is None:
        raise HTTPException(status_code=404, detail="School not found")
    data = sector.model_dump()
    data["school_name"] = school.name
    try:
        db_sector = crud.create_sector(db=db, sector=data)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Sector already exists in this school")
    return db_sector
