from pydantic import BaseModel

class BlockSerializer(BaseModel):
    id: int
    name: str
    sector_id: int
    geom: str

    class Config:
        orm_mode = True
