from pydantic import BaseModel

class SectorSerializer(BaseModel):
    id: int
    name: str
    school_id: int
    geom: str

    class Config:
        orm_mode = True
