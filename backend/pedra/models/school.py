from sqlalchemy import Column, Integer, String
from geoalchemy2 import Geometry
from pedra.models.base import Base
from sqlalchemy.orm import relationship
import uuid
from sqlalchemy.dialects.postgresql import UUID

class School(Base):
    __tablename__ = "schools"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(String, nullable=False)
    polygon = Column(Geometry("POLYGON", srid=4326), nullable=False)

    sectors = relationship("Sector", back_populates="school")

    blocks = relationship("Block", back_populates="school")

    problems = relationship("Problem", back_populates="school")

