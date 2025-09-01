from sqlalchemy import Column, Integer, String, ForeignKey, Float, Boolean
from geoalchemy2 import Geometry
from app.models.base import Base
from sqlalchemy.orm import relationship
import uuid
from sqlalchemy.dialects.postgresql import UUID, JSONB

class Problem(Base):
    __tablename__ = "problems"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(String, nullable=False)
    grade = Column(String, nullable=True)
    sitstart = Column(Boolean, nullable=True)
    longitud = Column(Float, nullable=True)
    altura = Column(Float, nullable=True)
    positions = Column(JSONB, nullable=True)  

    block_id = Column(UUID(as_uuid=True), ForeignKey("blocks.id"))
    block = relationship("Block", back_populates="problems")


