from sqlalchemy import Column, Integer, String, ForeignKey
from geoalchemy2 import Geometry
from pedra.models.base import Base
from sqlalchemy.orm import relationship
import uuid
from sqlalchemy.dialects.postgresql import UUID

class Problem(Base):
    __tablename__ = "problems"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(String, nullable=False)

    block_id = Column(UUID(as_uuid=True), ForeignKey("blocks.id"), nullable=False)
    block = relationship("Block", back_populates="problems")

    sector_id = Column(UUID(as_uuid=True), ForeignKey("sectors.id"), nullable=False)
    sector = relationship("Sector", back_populates="problems")

    school_id = Column(UUID(as_uuid=True), ForeignKey("schools.id"), nullable=False)
    school = relationship("School", back_populates="problems")


