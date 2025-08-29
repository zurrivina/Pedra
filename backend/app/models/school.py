from sqlalchemy import Column, Integer, String, ForeignKey
from geoalchemy2 import Geometry
from app.models.base import Base
from sqlalchemy.orm import relationship
import uuid
from sqlalchemy.dialects.postgresql import UUID

class School(Base):
    __tablename__ = "schools"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(String, nullable=False)
    area = Column(Geometry("POLYGON", srid=4326), nullable=True)

    sectors = relationship("Sector", back_populates="school", cascade="all, delete-orphan")