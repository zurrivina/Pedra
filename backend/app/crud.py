from sqlalchemy.orm import Session
from typing import Union, Dict, Optional
from uuid import uuid4, UUID
from . import models, schemas


def _to_dict(obj: Union[schemas.BaseModel, Dict]) -> Dict:
    """Convert Pydantic model or dict to dict"""
    if isinstance(obj, dict):
        return obj
    return obj.model_dump()


def get_school_by_id(db: Session, school_id: UUID):
    return db.query(models.School).filter(models.School.id == school_id).first()


def get_school_by_name(db: Session, name: str):
    return db.query(models.School).filter(models.School.name == name).first()


def get_schools(db: Session, skip: int = 0, limit: int = 100):
    return db.query(models.School).offset(skip).limit(limit).all()


def create_school(db: Session, school: Union[schemas.School, Dict]):
    data = _to_dict(school)
    # Filter out unknown fields
    valid_fields = {
        k: v for k, v in data.items() if k in [
            'id', 
            'name', 
            'geometry'
            ]
        }
    # Generate UUID if not provided
    if not valid_fields.get('id'):
        valid_fields['id'] = uuid4()
    db_school = models.School(**valid_fields)
    db.add(db_school)
    db.commit()
    db.refresh(db_school)
    return db_school


def get_sector_by_id(db: Session, sector_id: UUID):
    return db.query(models.Sector).filter(models.Sector.id == sector_id).first()


def get_sector_by_name(db: Session, name: str, school_id: UUID):
    return db.query(models.Sector).filter(models.Sector.name == name, models.Sector.school_id == school_id).first()


def get_sectors_by_school_id(db: Session, school_id: UUID):
    return db.query(models.Sector).filter(models.Sector.school_id == school_id).all()


def get_sectors(db: Session, skip: int = 0, limit: int = 100):
    return db.query(models.Sector).offset(skip).limit(limit).all()


def create_sector(db: Session, sector: Union[schemas.Sector, Dict]):
    data = _to_dict(sector)
    # Filter out unknown fields
    valid_fields = {
        k: v for k, v in data.items() if k in [
            'id',
            'name', 
            'school_id', 
            'school_name', 
            'geometry'
            ]
        }
    # Generate UUID if not provided
    if not valid_fields.get('id'):
        valid_fields['id'] = uuid4()
    db_sector = models.Sector(**valid_fields)
    db.add(db_sector)
    db.commit()
    db.refresh(db_sector)
    return db_sector


def get_block_by_id(db: Session, block_id: UUID):
    return db.query(models.Block).filter(models.Block.id == block_id).first()


def get_block_by_name(db: Session, name: str, sector_id: UUID):
    return db.query(models.Block).filter(models.Block.name == name, models.Block.sector_id == sector_id).first()


def get_blocks(db: Session, skip: int = 0, limit: int = 100):
    return db.query(models.Block).offset(skip).limit(limit).all()


def get_blocks_by_sector_id(db: Session, sector_id: UUID):
    return db.query(models.Block).filter(models.Block.sector_id == sector_id).all()


def create_block(db: Session, block: Union[schemas.Block, Dict]):
    data = _to_dict(block)
    # Filter out unknown fields
    valid_fields = {
        k: v for k, v in data.items() if k in [
            'id',
            'sector_id',
            'sector_name',
            'school_id',
            'school_name',
            'name',
            'model_path',
            'geometry'
        ]
    }
    # Generate UUID if not provided
    if not valid_fields.get('id'):
        valid_fields['id'] = uuid4()
    db_block = models.Block(**valid_fields)
    db.add(db_block)
    db.commit()
    db.refresh(db_block)
    return db_block
def get_route_by_id(db: Session, route_id: UUID):
    return db.query(models.Route).filter(models.Route.id == route_id).first()


def get_route_by_name(db: Session, name: str, block_id: UUID):
    return db.query(models.Route).filter(models.Route.name == name, models.Route.block_id == block_id).first()


def get_routes_by_block_id(db: Session, block_id: UUID):
    return db.query(models.Route).filter(models.Route.block_id == block_id).all()


def create_route(db: Session, route: Union[schemas.Route, Dict]):
    data = _to_dict(route)
    # Filter out unknown fields
    valid_fields = {
        k: v for k, v in data.items() if k in [
            'id',
            'block_id',
            'block_name',
            'sector_id',
            'sector_name',
            'school_id',
            'school_name',
            'name',
            'grade',
            'grade_ss',
            'length',
            'height',
            'geometry'
        ]
    }
    # Generate UUID if not provided
    if not valid_fields.get('id'):
        valid_fields['id'] = uuid4()
    db_route = models.Route(**valid_fields)
    db.add(db_route)
    db.commit()
    db.refresh(db_route)
    return db_route


def get_user_by_username(db: Session, username: str):
    return db.query(models.User).filter(models.User.username == username).first()


def get_user_by_email(db: Session, email: str):
    return db.query(models.User).filter(models.User.email == email).first()


def get_user_by_id(db: Session, user_id: UUID):
    return db.query(models.User).filter(models.User.id == user_id).first()


def create_user(db: Session, user: schemas.UserCreate):
    from passlib.context import CryptContext
    pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
    hashed_password = pwd_context.hash(user.password)
    db_user = models.User(
        id=uuid4(),
        username=user.username,
        email=user.email,
        hashed_password=hashed_password
    )
    db.add(db_user)
    db.commit()
    db.refresh(db_user)
    return db_user