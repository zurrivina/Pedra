from pydantic import BaseModel
from typing import List, Optional
from .block import BlockSerializer


class SectorSerializer(BaseModel):
    id: str
    name: str
    area: Optional[str]
    blocks: Optional[List[BlockSerializer]] = []

    class Config:
        orm_mode = True
