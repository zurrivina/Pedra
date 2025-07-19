from sqlalchemy import Column, Integer, String, ForeignKey, func
from geoalchemy2 import Geometry
from pedra.models.base import Base
from sqlalchemy.orm import relationship
import uuid
from sqlalchemy.dialects.postgresql import UUID, TIMESTAMP

class Editor(Base):
    __tablename__ = "editors"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(String, unique=True, nullable=False)

    email = Column(String, unique=True, nullable=False)
    phone = Column(String, unique=True)
    password = Column(String, nullable=False)    
    last_connection = Column(
        TIMESTAMP, nullable=True, default=func.current_timestamp()
    )