
from pydantic import BaseModel, EmailStr
from typing import Optional

class EditorRegister(BaseModel):
    name: str
    email: EmailStr
    phone: Optional[str] = None
    password: str