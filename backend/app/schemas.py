from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class SchoolBase(BaseModel):
    id: str
    name: str
    geometry: Optional[bytes] = None


class SchoolCreate(SchoolBase):
    pass


class School(SchoolBase):
    created_at: datetime

    class Config:
        from_attributes = True


class SectorBase(BaseModel):
    id: str
    school_id: str
    name: str
    geometry: Optional[bytes] = None


class SectorCreate(SectorBase):
    pass


class Sector(SectorBase):
    created_at: datetime

    class Config:
        from_attributes = True


class BlockBase(BaseModel):
    id: str
    sector_id: str
    school_id: str
    name: str
    geometry: Optional[bytes] = None
    model_path: Optional[str] = None


class BlockCreate(BlockBase):
    pass


class Block(BlockBase):
    created_at: datetime

    class Config:
        from_attributes = True


class RouteBase(BaseModel):
    id: str
    block_id: str
    name: str
    grade: str
    description: Optional[str] = None
    geometry: Optional[bytes] = None


class RouteCreate(RouteBase):
    pass


class Route(RouteBase):
    created_at: datetime

    class Config:
        from_attributes = True


class UserBase(BaseModel):
    username: str
    email: str


class UserCreate(UserBase):
    password: str


class User(UserBase):
    id: str
    created_at: datetime

    class Config:
        from_attributes = True


class Token(BaseModel):
    access_token: str
    token_type: str


class TokenData(BaseModel):
    username: Optional[str] = None