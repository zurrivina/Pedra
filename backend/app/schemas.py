from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator


class _GeoInputMixin(BaseModel):
    """Input fields for entities that accept a location as lat/lng or WKT."""

    lat: Optional[float] = None
    lng: Optional[float] = None
    geometry: Optional[str] = None

    @model_validator(mode="before")
    def convert_lat_lng(cls, values):
        """Input convention: a lat/lng pair becomes a POINT geometry."""
        if isinstance(values, dict):
            lat, lng = values.get("lat"), values.get("lng")
            if lat is not None and lng is not None and not values.get("geometry"):
                values["geometry"] = f"POINT ({lng} {lat})"
        return values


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


class Position(BaseModel):
    lat: float
    lon: float
    height: float


class RouteWrite(BaseModel):
    name: str = Field(min_length=1)
    grade: Optional[str] = None
    grade_ss: Optional[str] = None
    length: Optional[float] = None
    height: Optional[float] = None
    positions: list[Position] = []


class RouteUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1)
    grade: Optional[str] = None
    grade_ss: Optional[str] = None
    length: Optional[float] = None
    height: Optional[float] = None
    positions: Optional[list[Position]] = None


class Block(BaseModel):
    """Response schema. Creation input is BlockCreate (lat/lng -> geometry)."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str

    sector_id: UUID
    school_id: UUID

    sector_name: str
    school_name: str

    model_path: Optional[str] = None
    geometry: Optional[str] = None
    h3_index: Optional[str] = None
    centroid_lat: Optional[float] = None
    centroid_lng: Optional[float] = None


class BlockCreate(_GeoInputMixin):
    name: str
    sector_id: UUID
    model_path: Optional[str] = None
    h3_index: Optional[str] = None
    centroid_lat: Optional[float] = None
    centroid_lng: Optional[float] = None


class Sector(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    school_id: UUID
    school_name: str
    geometry: Optional[str] = None


class SectorCreate(_GeoInputMixin):
    name: str
    school_id: UUID


class School(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    geometry: Optional[str] = None


class SchoolCreate(_GeoInputMixin):
    name: str


class User(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    username: str
    email: EmailStr
    is_active: bool
    is_admin: bool
    created_at: datetime


class UserCreate(BaseModel):
    username: str = Field(min_length=3, max_length=50)
    email: EmailStr
    password: str = Field(min_length=8)

    @field_validator("password")
    @classmethod
    def _bcrypt_limit(cls, v: str) -> str:
        # 72 bytes is bcrypt's hard ceiling (bytes, not chars); longer passwords fail at hash time.
        if len(v.encode()) > 72:
            raise ValueError("password must be at most 72 bytes when UTF-8 encoded")
        return v


class Token(BaseModel):
    access_token: str
    token_type: str
