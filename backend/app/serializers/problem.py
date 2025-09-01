from pydantic import BaseModel
from typing import List, Optional

class PositionSerializer(BaseModel):
    lat: float
    lon: float
    height: float

class ProblemSerializer(BaseModel):
    id: str
    name: str
    grade: str
    sitstart: bool
    longitud: float
    altura: float
    positions: Optional[List[PositionSerializer]] = []

    class Config:
        orm_mode = True
