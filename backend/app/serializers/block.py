from pydantic import BaseModel
from typing import List, Optional
from .problem import ProblemSerializer

class BlockSerializer(BaseModel):
    id: str
    name: str
    point: str

    problems: Optional[List[ProblemSerializer]] = []

    class Config:
        orm_mode = True
