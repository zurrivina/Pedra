from sqlalchemy import Column, Integer, String, ForeignKey
from geoalchemy2 import Geometry
from pedra.models.base import Base
from sqlalchemy.orm import relationship
import uuid
from sqlalchemy.dialects.postgresql import UUID

class Sector(Base):
    __tablename__ = "sectors"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(String, nullable=False)
    polygon = Column(Geometry("POLYGON", srid=4326), nullable=False)

    school_id = Column(UUID(as_uuid=True), ForeignKey("schools.id"), nullable=False)
    school = relationship("School", back_populates="sectors")  

    blocks = relationship("Block", back_populates="sector")

    problems = relationship("Problem", back_populates="sector")

