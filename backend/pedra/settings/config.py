import os
from pydantic_settings import BaseSettings
from pydantic import Field

class Settings(BaseSettings):
    app_name: str = Field(default="Pedra API")
    database_url: str = Field(...)

def get_settings():
    # Construir DATABASE_URL si no existe, a partir de las variables POSTGRES_*
    if "DATABASE_URL" not in os.environ:
        user = os.getenv("POSTGRES_USER", "pedra")
        password = os.getenv("POSTGRES_PASSWORD", "pedra_pass")
        db = os.getenv("POSTGRES_DB", "pedra")
        host = os.getenv("POSTGRES_HOST", "pedra-db")
        os.environ["DATABASE_URL"] = f"postgresql://{user}:{password}@{host}:5432/{db}"
    return Settings()

settings = get_settings()
