from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, Session
from settings.config import settings

engine = create_engine(settings.database_url)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# Dependency para inyectar la sesión DB en FastAPI
def get_db() -> Session:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()