from pydantic import BaseModel

class ProblemSerializer(BaseModel):
    id: str
    name: str
    grade: str
    sitstart: bool
    longitud: float
    altura: float

    block_id: str
    block_name: str

    class Config:
        orm_mode = True
