from pydantic import BaseModel

class ProblemSerializer(BaseModel):
    id: int
    name: str
    block_id: int
    geom: str

    class Config:
        orm_mode = True
