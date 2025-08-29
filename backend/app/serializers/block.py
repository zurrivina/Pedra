from pydantic import BaseModel

class BlockSerializer(BaseModel):
    id: str
    name: str
    geom: str

    class Config:
        orm_mode = True
