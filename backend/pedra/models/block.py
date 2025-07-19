from sqlalchemy import Column, Integer, String, ForeignKey
from geoalchemy2 import Geometry
from pedra.models.base import Base
from sqlalchemy.orm import relationship
import uuid
from sqlalchemy.dialects.postgresql import UUID

class Block(Base):
    __tablename__ = "blocks"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(String, nullable=False)
    point = Column(Geometry("POINT", srid=4326), nullable=False)

    sector_id = Column(UUID(as_uuid=True), ForeignKey("sectors.id"), nullable=False)
    sector = relationship("Sector", back_populates="blocks")

    school_id = Column(UUID(as_uuid=True), ForeignKey("schools.id"), nullable=False)
    school = relationship("School", back_populates="blocks")

    problems = relationship("Problem", back_populates="block")

    mesh_file = Column(String)
