from pydantic import BaseModel, EmailStr, ConfigDict, model_validator
from typing import Optional
from datetime import datetime
from uuid import UUID


class Route(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    grade: Optional[str] = None
    grade_ss: Optional[str] = None
    length: Optional[float] = None
    height: Optional[float] = None

    block_id: UUID
    sector_id: UUID
    school_id: UUID

    block_name: str
    sector_name: str
    school_name: str

    geometry: Optional[str] = None


class Block(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str

    sector_id: UUID
    school_id: UUID

    sector_name: str
    school_name: str

    model_path: Optional[str] = None
    geometry: Optional[str] = None
    lat: Optional[float] = None
    lng: Optional[float] = None
    h3_index: Optional[str] = None
    centroid_lat: Optional[float] = None
    centroid_lng: Optional[float] = None

    @model_validator(mode='before')
    def convert_lat_lng(cls, values):
        if isinstance(values, dict):
            lat = values.get('lat')
            lng = values.get('lng')
            if lat is not None and lng is not None and not values.get('geometry'):
                values['geometry'] = f'POINT ({lng} {lat})'
        return values


class Sector(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str

    school_id: UUID

    school_name: str

    geometry: Optional[str] = None
    lat: Optional[float] = None
    lng: Optional[float] = None

    @model_validator(mode='before')
    def convert_lat_lng(cls, values):
        if isinstance(values, dict):
            lat = values.get('lat')
            lng = values.get('lng')
            if lat is not None and lng is not None and not values.get('geometry'):
                values['geometry'] = f'POINT ({lng} {lat})'
        return values


class School(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str

    geometry: Optional[str] = None
    lat: Optional[float] = None
    lng: Optional[float] = None

    @model_validator(mode='before')
    def convert_lat_lng(cls, values):
        if isinstance(values, dict):
            lat = values.get('lat')
            lng = values.get('lng')
            if lat is not None and lng is not None and not values.get('geometry'):
                values['geometry'] = f'POINT ({lng} {lat})'
        return values


class User(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    username: str
    email: EmailStr
    is_active: bool
    is_admin: bool
    created_at: datetime


class UserCreate(BaseModel):
    username: str
    email: EmailStr
    password: str


class UserLogin(BaseModel):
    username: str
    password: str


class Token(BaseModel):
    access_token: str
    token_type: str


class TokenData(BaseModel):
    username: Optional[str] = None
