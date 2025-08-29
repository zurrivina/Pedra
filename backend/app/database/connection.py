import logging
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy.orm import sessionmaker
from app.settings.config import settings
from app.models.base import Base
from app.models.school import School
from app.models.sector import Sector
from app.models.block import Block
from app.models.problem import Problem

# Configurar logger
logging.basicConfig()
logging.getLogger('sqlalchemy.engine').setLevel(logging.INFO)

# Construir la URL asíncrona si no lo es
DATABASE_URL = settings.database_url
if DATABASE_URL.startswith("postgresql://") and not DATABASE_URL.startswith("postgresql+asyncpg://"):
    DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+asyncpg://", 1)

print(f"[DEBUG] Async SQLAlchemy engine URL: {DATABASE_URL}")

# Crear engine asíncrono
engine = create_async_engine(
    DATABASE_URL,
    echo=True,  # Puedes poner False en producción
    future=True
)

# Crear sessionmaker asíncrono
AsyncSessionLocal = sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False
)

# Dependency para FastAPI
async def get_db() -> AsyncSession:
    """
    Generador de sesión asíncrona para inyección en FastAPI.
    """
    async with AsyncSessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()

# Función opcional para inicializar la base (crear tablas)
async def init_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
