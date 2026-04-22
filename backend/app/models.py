import os
from sqlalchemy import (
    Column, 
    String, 
    TIMESTAMP, 
    func, 
    Float,
    ForeignKey,
    Boolean, 
    DateTime,
    Uuid
)
from sqlalchemy.orm import relationship
from .database import Base
from uuid import uuid4

USE_POSTGRES = os.getenv("USE_POSTGRES", "false").lower() == "true"

class Route(Base):
    __tablename__ = "routes"

    id = Column(Uuid, primary_key=True, index=True, default=uuid4)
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

    if USE_POSTGRES:
        block = relationship(
            "Block", 
            back_populates="routes", 
            lazy='selectin', 
            foreign_keys=[block_id]
            )

        sector = relationship(
            "Sector", 
            back_populates="routes", 
            lazy='selectin', 
            foreign_keys=[sector_id]
            )
        
        school = relationship(
            "School", 
            back_populates="routes", 
            lazy='selectin', 
            foreign_keys=[school_id]
            )


class Block(Base):
    __tablename__ = "blocks"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    name = Column(String, nullable=False)
    geometry = Column(String, nullable=True)

    sector_id = Column(Uuid(as_uuid=True), ForeignKey("sectors.id"))
    school_id = Column(Uuid(as_uuid=True), ForeignKey("schools.id"))

    sector_name = Column(String)
    school_name = Column(String)

    if USE_POSTGRES:
        sector = relationship(
            "Sector", 
            back_populates="blocks", 
            lazy='selectin', 
            foreign_keys=[sector_id]
            )
        
        school = relationship(
            "School", 
            back_populates="blocks", 
            lazy='selectin', 
            foreign_keys=[school_id]
            )

        routes = relationship(
            "Route", 
            back_populates="block", 
            cascade="all, delete-orphan", 
            lazy='selectin', 
            foreign_keys="[Route.block_id]"
            )
    

class Sector(Base):
    __tablename__ = "sectors"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    name = Column(String, nullable=False)
    geometry = Column(String)

    school_id = Column(Uuid(as_uuid=True), ForeignKey("schools.id"))

    school_name = Column(String)

    if USE_POSTGRES:
        school = relationship(
            "School", 
            back_populates="sectors", 
            lazy='selectin', 
            foreign_keys=[school_id]
            )
        
        blocks = relationship(
            "Block", 
            back_populates="sector", 
            cascade="all, delete-orphan", 
            lazy='selectin',
            foreign_keys="[Block.sector_id]"
            )
        
        routes = relationship(
            "Route", 
            back_populates="sector", 
            cascade="all, delete-orphan", 
            lazy='selectin',
            foreign_keys="[Route.sector_id]"
            )
    

class School(Base):
    __tablename__ = "schools"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid4)
    name = Column(String, nullable=False)
    geometry = Column(String)

    if USE_POSTGRES:
        sectors = relationship(
            "Sector", 
            back_populates="school", 
            cascade="all, delete-orphan", 
            lazy='selectin',
            foreign_keys="[Sector.school_id]"
            )
        
        blocks = relationship(
            "Block", 
            back_populates="school", 
            cascade="all, delete-orphan", 
            lazy='selectin',
            foreign_keys="[Block.school_id]"
            )
        
        routes = relationship(
            "Route", 
            back_populates="school", 
            cascade="all, delete-orphan", 
            lazy='selectin',
            foreign_keys="[Route.school_id]"
            )
    

class User(Base):
    __tablename__ = "users"

    id = Column(Uuid, primary_key=True, index=True, default=uuid4)
    username = Column(String, unique=True, nullable=False)
    email = Column(String, unique=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    is_active = Column(Boolean, default=True)
    is_admin = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class Reconstruction(Base):
    __tablename__ = "reconstructions"

    id = Column(Uuid, primary_key=True, index=True, default=uuid4)
    block_id = Column(Uuid, index=True)
    status = Column(String)
    progress = Column(Float, default=0.0)
    started_at = Column(TIMESTAMP, server_default=func.now())