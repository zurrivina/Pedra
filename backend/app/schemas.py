from pydantic import BaseModel, EmailStr, validator
from typing import List, Optional
from datetime import datetime
from uuid import UUID
from shapely import wkt


class Route(BaseModel):
    id: UUID
    name: str
    grade: str
    grade_ss: str
    length: float
    height: float

    block_id: UUID
    sector_id: UUID
    school_id: UUID

    block_name: str
    sector_name: str
    school_name: str

    geometry: Optional[str] = None
    @validator('geometry')
    def validate_geometry(cls, v):
        if v is not None:
            try:
                wkt.loads(v)
            except Exception:
                raise ValueError('Invalid WKT geometry')
        return v

    class Config:
        from_attributes = True


class Block(BaseModel):
    id: UUID
    name: str

    sector_id: UUID
    school_id: UUID

    sector_name: str
    school_name: str

    geometry: Optional[str] = None
    @validator('geometry')
    def validate_geometry(cls, v):
        if v is not None:
            try:
                wkt.loads(v)
            except Exception:
                raise ValueError('Invalid WKT geometry')
        return v

    class Config:
        from_attributes = True


class Sector(BaseModel):
    id: UUID
    name: str

    school_id: UUID

    school_name: str

    geometry: Optional[str] = None
    @validator('geometry')
    def validate_geometry(cls, v):
        if v is not None:
            try:
                wkt.loads(v)
            except Exception:
                raise ValueError('Invalid WKT geometry')
        return v

    class Config:
        from_attributes = True


class School(BaseModel):
    id: UUID
    name: str

    geometry: Optional[str] = None

    @validator('geometry')
    def validate_geometry(cls, v):
        if v is not None:
            try:
                wkt.loads(v)
            except Exception:
                raise ValueError('Invalid WKT geometry')
        return v

    class Config:
        from_attributes = True


class User(BaseModel):
    id: UUID
    username: str
    email: EmailStr
    is_active: bool
    is_admin: bool
    created_at: datetime

    class Config:
        from_attributes = True


class UserCreate(User):
    password: str


class UserLogin(BaseModel):
    username: str
    password: str


class Token(BaseModel):
    access_token: str
    token_type: str


class TokenData(BaseModel):
    username: Optional[str] = None