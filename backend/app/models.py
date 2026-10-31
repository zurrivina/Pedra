from datetime import datetime, timezone
from uuid import uuid4

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    String,
    UniqueConstraint,
    Uuid,
)

from .database import Base


class Route(Base):
    __tablename__ = "routes"
    __table_args__ = (UniqueConstraint("name", "block_id"),)

    id = Column(Uuid(as_uuid=True), primary_key=True, index=True, default=uuid4)
    name = Column(String, nullable=False)
    grade = Column(String, nullable=True)
    grade_ss = Column(String, nullable=True)
    length = Column(Float, nullable=True)
    height = Column(Float, nullable=True)
    geometry = Column(String, nullable=True)

    block_id = Column(Uuid(as_uuid=True), ForeignKey("blocks.id"))
    sector_id = Column(Uuid(as_uuid=True), ForeignKey("sectors.id"))
    school_id = Column(Uuid(as_uuid=True), ForeignKey("schools.id"))

    block_name = Column(String)
    sector_name = Column(String)
    school_name = Column(String)


class Block(Base):
    __tablename__ = "blocks"
    __table_args__ = (UniqueConstraint("name", "sector_id"),)

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    name = Column(String, nullable=False)
    model_path = Column(String, nullable=True)
    geometry = Column(String, nullable=True)
    h3_index = Column(String, nullable=True)
    centroid_lat = Column(Float, nullable=True)
    centroid_lng = Column(Float, nullable=True)

    sector_id = Column(Uuid(as_uuid=True), ForeignKey("sectors.id"))
    school_id = Column(Uuid(as_uuid=True), ForeignKey("schools.id"))

    sector_name = Column(String)
    school_name = Column(String)


class Sector(Base):
    __tablename__ = "sectors"
    __table_args__ = (UniqueConstraint("name", "school_id"),)

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    name = Column(String, nullable=False)
    geometry = Column(String)

    school_id = Column(Uuid(as_uuid=True), ForeignKey("schools.id"))

    school_name = Column(String)


class School(Base):
    __tablename__ = "schools"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    name = Column(String, nullable=False, unique=True)
    geometry = Column(String)


class User(Base):
    __tablename__ = "users"

    id = Column(Uuid, primary_key=True, index=True, default=uuid4)
    username = Column(String, unique=True, nullable=False)
    email = Column(String, unique=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    is_active = Column(Boolean, default=True)
    is_admin = Column(Boolean, default=False, nullable=False)
    # Python-side default: DuckDB's now() requires the pytz module.
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
