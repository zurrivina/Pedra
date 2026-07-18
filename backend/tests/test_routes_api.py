import pytest
from httpx import AsyncClient
from app.main import app
from app.database import engine, Base
from uuid import uuid4


@pytest.fixture(autouse=True)
def setup_db():
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


@pytest.mark.asyncio
async def test_get_block_routes_returns_list():
    fake_id = str(uuid4())
    async with AsyncClient(app=app, base_url="http://testserver") as client:
        response = await client.get(f"/api/v1/blocks/{fake_id}/routes")
        assert response.status_code == 200
        assert isinstance(response.json(), list)
