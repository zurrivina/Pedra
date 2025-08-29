from sqlalchemy import Column, Integer, String, ForeignKey, Float, Boolean
from geoalchemy2 import Geometry
from app.models.base import Base
from sqlalchemy.orm import relationship
import uuid
from sqlalchemy.dialects.postgresql import UUID

class Sector(Base):
    __tablename__ = "sectors"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(String, nullable=False)
    area = Column(Geometry("POLYGON", srid=4326), nullable=True)

    school_id = Column(UUID(as_uuid=True), ForeignKey("schools.id"))
    school = relationship("School", back_populates="sectors")

    blocks = relationship("Block", back_populates="sector", cascade="all, delete-orphan")


