from sqlalchemy import Column, Integer, String, ForeignKey
from geoalchemy2 import Geometry
from app.models.base import Base
from sqlalchemy.orm import relationship
import uuid
from sqlalchemy.dialects.postgresql import UUID

class Block(Base):
    __tablename__ = "blocks"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(String, nullable=False)
    point = Column(Geometry("POINT", srid=4326), nullable=False)

    sector_id = Column(UUID(as_uuid=True), ForeignKey("sectors.id"))
    sector = relationship("Sector", back_populates="blocks")

    problems = relationship("Problem", back_populates="block", cascade="all, delete-orphan")