from typing import Dict
from uuid import UUID

from sqlalchemy.orm import Session

from . import models, schemas


def _create(db: Session, model, data: Dict):
    """Insert a row from the model's own columns. The caller owns the transaction."""
    columns = model.__table__.columns.keys()
    obj = model(**{k: v for k, v in data.items() if k in columns})
    db.add(obj)
    db.flush()
    return obj


def get_school_by_name(db: Session, name: str):
    return db.query(models.School).filter(models.School.name == name).first()


def create_school(db: Session, school: Dict):
    return _create(db, models.School, school)


def get_sector_by_name(db: Session, name: str, school_id: UUID):
    return db.query(models.Sector).filter(
        models.Sector.name == name, models.Sector.school_id == school_id
    ).first()


def create_sector(db: Session, sector: Dict):
    return _create(db, models.Sector, sector)


def get_block_by_name(db: Session, name: str, sector_id: UUID):
    return db.query(models.Block).filter(
        models.Block.name == name, models.Block.sector_id == sector_id
    ).first()


def create_block(db: Session, block: Dict):
    return _create(db, models.Block, block)


def get_route_by_name(db: Session, name: str, block_id: UUID):
    return db.query(models.Route).filter(
        models.Route.name == name, models.Route.block_id == block_id
    ).first()


def create_route(db: Session, route: Dict):
    return _create(db, models.Route, route)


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
