from pydantic import BaseModel

class ProblemSerializer(BaseModel):
    id: str
    name: str
    grade: str
    sitstart: bool
    longitud: float
    altura: float

    class Config:
        orm_mode = True
