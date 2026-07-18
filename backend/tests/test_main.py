import os

os.environ.setdefault("DATABASE_URL", "duckdb:///:memory:")

import pytest
from httpx import AsyncClient
from app.main import app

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