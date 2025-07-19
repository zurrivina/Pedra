from pydantic import BaseModel

class SchoolSerializer(BaseModel):
    id: int
    name: str
    geom: str  # WKT o GeoJSON string

    class Config:
        orm_mode = True
