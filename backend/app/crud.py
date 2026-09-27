from typing import Dict, Union
from uuid import UUID

from sqlalchemy.orm import Session

from . import models, schemas


def _to_dict(obj: Union[schemas.BaseModel, Dict]) -> Dict:
    """Convert Pydantic model or dict to dict."""
    if isinstance(obj, dict):
        return obj
    return obj.model_dump()


def _create(db: Session, model, data: Dict):
    """Insert a row from the model's own columns. The caller owns the transaction."""
    columns = model.__table__.columns.keys()
    obj = model(**{k: v for k, v in data.items() if k in columns})
    db.add(obj)
    db.flush()
    return obj


def get_school_by_id(db: Session, school_id: UUID):
    return db.query(models.School).filter(models.School.id == school_id).first()


def get_school_by_name(db: Session, name: str):
    return db.query(models.School).filter(models.School.name == name).first()


def get_schools(db: Session, skip: int = 0, limit: int = 100):
    return db.query(models.School).offset(skip).limit(limit).all()


def create_school(db: Session, school: Union[schemas.SchoolCreate, Dict]):
    return _create(db, models.School, _to_dict(school))


def get_sector_by_id(db: Session, sector_id: UUID):
    return db.query(models.Sector).filter(models.Sector.id == sector_id).first()


def get_sector_by_name(db: Session, name: str, school_id: UUID):
    return db.query(models.Sector).filter(
        models.Sector.name == name, models.Sector.school_id == school_id
    ).first()


def get_sectors_by_school_id(db: Session, school_id: UUID):
    return db.query(models.Sector).filter(models.Sector.school_id == school_id).all()


def get_sectors(db: Session, skip: int = 0, limit: int = 100):
    return db.query(models.Sector).offset(skip).limit(limit).all()


def create_sector(db: Session, sector: Union[schemas.SectorCreate, Dict]):
    return _create(db, models.Sector, _to_dict(sector))


def get_block_by_id(db: Session, block_id: UUID):
    return db.query(models.Block).filter(models.Block.id == block_id).first()


def get_block_by_name(db: Session, name: str, sector_id: UUID):
    return db.query(models.Block).filter(
        models.Block.name == name, models.Block.sector_id == sector_id
    ).first()


def get_blocks(db: Session, skip: int = 0, limit: int = 100):
    return db.query(models.Block).offset(skip).limit(limit).all()


def create_block(db: Session, block: Union[schemas.BlockCreate, Dict]):
    return _create(db, models.Block, _to_dict(block))


def get_route_by_name(db: Session, name: str, block_id: UUID):
    return db.query(models.Route).filter(
        models.Route.name == name, models.Route.block_id == block_id
    ).first()


def create_route(db: Session, route: Union[schemas.Route, Dict]):
    return _create(db, models.Route, _to_dict(route))


def get_user_by_username(db: Session, username: str):
    return db.query(models.User).filter(models.User.username == username).first()


def get_user_by_email(db: Session, email: str):
    return db.query(models.User).filter(models.User.email == email).first()


def create_user(db: Session, user: schemas.UserCreate, hashed_password: str):
    return _create(db, models.User, {
        "username": user.username,
        "email": user.email,
        "hashed_password": hashed_password,
    })
