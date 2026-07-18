import os
import tempfile

os.environ.setdefault("DATABASE_URL", "duckdb:///:memory:")

import pytest
from httpx import AsyncClient
from app.main import app
from app.database import get_db
from app import models
from sqlalchemy.orm import sessionmaker
from sqlalchemy import create_engine

@pytest.mark.asyncio
async def test_root():
    async with AsyncClient(app=app, base_url="http://testserver") as client:
        response = await client.get("/")
        assert response.status_code == 200
        assert response.json() == {"message": "Welcome to Pedra Backend"}

@pytest.mark.asyncio
async def test_health():
    async with AsyncClient(app=app, base_url="http://testserver") as client:
        response = await client.get("/api/v1/health")
        assert response.status_code == 200
        assert response.json() == {"status": "ok"}

@pytest.fixture
def test_db():
    # Create a temporary database for testing
    db_file = tempfile.NamedTemporaryFile(delete=False)
    db_file.close()
    db_url = f"duckdb:///{db_file.name}"
    engine = create_engine(db_url)
    models.Base.metadata.create_all(bind=engine)
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
        os.unlink(db_file.name)