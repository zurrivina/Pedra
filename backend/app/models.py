from sqlalchemy import Column, String, LargeBinary, TIMESTAMP, func, Integer, Float, JSON
from .database import Base


class School(Base):
    __tablename__ = "schools"

    id = Column(String, primary_key=True, index=True)
    name = Column(String, index=True)
    geometry = Column(LargeBinary)
    created_at = Column(TIMESTAMP, server_default=func.now())


class Sector(Base):
    __tablename__ = "sectors"

    id = Column(String, primary_key=True, index=True)
    school_id = Column(String, index=True)
    name = Column(String, index=True)
    geometry = Column(LargeBinary)
    created_at = Column(TIMESTAMP, server_default=func.now())


class Block(Base):
    __tablename__ = "blocks"

    id = Column(String, primary_key=True, index=True)
    sector_id = Column(String, index=True)
    school_id = Column(String, index=True)
    name = Column(String, index=True)
    geometry = Column(LargeBinary)
    model_path = Column(String)
    created_at = Column(TIMESTAMP, server_default=func.now())


class Route(Base):
    __tablename__ = "routes"

    id = Column(String, primary_key=True, index=True)
    block_id = Column(String, index=True)
    name = Column(String, index=True)
    grade = Column(String, index=True)
    description = Column(String)
    geometry = Column(LargeBinary)
    created_at = Column(TIMESTAMP, server_default=func.now())


class User(Base):
    __tablename__ = "users"

    id = Column(String, primary_key=True, index=True)
    username = Column(String, unique=True, index=True)
    email = Column(String, unique=True, index=True)
    password_hash = Column(String)
    created_at = Column(TIMESTAMP, server_default=func.now())


class Reconstruction(Base):
    __tablename__ = "reconstructions"

    id = Column(String, primary_key=True, index=True)
    block_id = Column(String, index=True)
    status = Column(String)
    model_path = Column(String)
    progress = Column(Float, default=0.0)
    started_at = Column(TIMESTAMP, server_default=func.now())