from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import crud, models, schemas
from ..database import get_db
from .auth import get_current_admin

router = APIRouter()


@router.get("/schools/", response_model=list[schemas.School])
def read_schools(skip: int = 0, limit: int = 100, db: Session = Depends(get_db)):
    return db.query(models.School).offset(skip).limit(limit).all()


@router.get("/schools/{school_id}", response_model=schemas.School)
def read_school(school_id: UUID, db: Session = Depends(get_db)):
    db_school = db.get(models.School, school_id)
    if db_school is None:
        raise HTTPException(status_code=404, detail="School not found")
    return db_school


@router.post("/schools/", response_model=schemas.School)
def create_school(
    school: schemas.SchoolCreate,
    db: Session = Depends(get_db),
    current_user: schemas.User = Depends(get_current_admin),
):
    try:
        db_school = crud.create_school(db, school.model_dump())
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="School already exists")
    return db_school
