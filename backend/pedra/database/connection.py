from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy.orm import sessionmaker
from sqlalchemy import MetaData
from settings.config import settings
import logging

# Configuración del logger
logging.basicConfig()
logging.getLogger('sqlalchemy.engine').setLevel(logging.INFO)

# URL de conexión
DATABASE_URL = settings.database_url

# Asegurar que usamos asyncpg
if not DATABASE_URL.startswith("postgresql+asyncpg://"):
    DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+asyncpg://")

print(f"[DEBUG] Async SQLAlchemy engine URL: {DATABASE_URL}")

# Crear el motor asíncrono
engine = create_async_engine(
    DATABASE_URL,
    echo=True,
    pool_size=5,
    max_overflow=10
)

# Session maker asíncrono
AsyncSessionLocal = sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False
)

# Base para los modelos
from pedra.models.base import Base
# Importar los modelos para registrar las tablas
from pedra.models.school import School
from pedra.models.sector import Sector
from pedra.models.block import Block
from pedra.models.problem import Problem

async def get_db():
    async with AsyncSessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()

