from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from .. import crud, models, schemas
from ..database import get_db

router = APIRouter()


@router.get("/sectors/", response_model=list[schemas.Sector])
def read_sectors(skip: int = 0, limit: int = 100, school_id: str = None, db: Session = Depends(get_db)):
    query = db.query(models.Sector)
    if school_id:
        query = query.filter(models.Sector.school_id == school_id)
    sectors = query.offset(skip).limit(limit).all()
    return sectors


@router.get("/sectors/{sector_id}", response_model=schemas.Sector)
def read_sector(sector_id: str, db: Session = Depends(get_db)):
    db_sector = crud.get_sector(db, sector_id=sector_id)
    if db_sector is None:
        raise HTTPException(status_code=404, detail="Sector not found")
    return db_sector


@router.post("/sectors/", response_model=schemas.Sector)
def create_sector(sector: schemas.SectorCreate, db: Session = Depends(get_db)):
    return crud.create_sector(db=db, sector=sector)