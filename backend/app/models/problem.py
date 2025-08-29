from sqlalchemy import Column, Integer, String, ForeignKey, Float, Boolean
from geoalchemy2 import Geometry
from app.models.base import Base
from sqlalchemy.orm import relationship
import uuid
from sqlalchemy.dialects.postgresql import UUID

class Problem(Base):
    __tablename__ = "problems"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(String, nullable=False)
    grade = Column(String, nullable=False)
    sitstart = Column(Boolean, nullable=True)
    longitud = Column(Float, nullable=False)
    altura = Column(Float, nullable=False)  

    block_id = Column(UUID(as_uuid=True), ForeignKey("blocks.id"), nullable=False)
    block_name = Column(String, nullable=False)
    block = relationship("Block", back_populates="problems")


