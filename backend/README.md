# Pedra Backend

## Purpose

Backend API for Pedra using FastAPI and DuckDB. Handles data model CRUD (schools, sectors, blocks, routes, users), authentication, and file-based ingestion.

## Technologies and Versions

- Python 3.10+
- FastAPI 0.104.1
- SQLAlchemy 2.0
- DuckDB 1.5.1
- pydantic 1.10.13
- python-jose[cryptography] 3.5.0
- uvicorn 0.24.0
- passlib[bcrypt] 1.7.4
- shapely 2.0.6

## Project Layout

- `app/main.py`: FastAPI app entrypoint
- `app/database.py`: SQLAlchemy engine + session
- `app/models.py`: ORM models
- `app/schemas.py`: Pydantic request/response models
- `app/crud.py`: DB operations
- `app/api/*.py`: routers for schools/sectors/blocks/auth/sync

## Usage

1. Install dependencies with Poetry

```bash
cd backend
poetry install
```

2. Run server

```bash
poetry run uvicorn app.main:app --host 0.0.0.0 --port 10000 --reload
```

Alternative (single command):

```bash
poetry install && poetry run uvicorn app.main:app --host 0.0.0.0 --port 10000 --reload
```

3. Confirm health

```
curl http://localhost:10000/api/v1/health
```

## Testing

Run the test suite:

```bash
poetry run pytest -q
```

Or with verbose output:

```bash
poetry run pytest -v
```

## Configuration

- `UPLOADS_DIR` default `./3dmodels` (backend looks for this path when running /sync/import)
- `DATABASE_URL` currently built from project absolute path by default to `databases/main.duckdb`

## Important Endpoints

- `GET /api/v1/schools`
- `GET /api/v1/sectors`
- `GET /api/v1/blocks`
- `POST /api/v1/schools`, `/sectors`, `/blocks`
- `POST /api/v1/auth/register`
- `POST /api/v1/auth/token`
- `POST /api/v1/sync/import`
- `GET /api/v1/blocks/{block_id}/metadata`

## Notes

- To run with Docker, use `docker-compose.yml` in repo root.
- `databases/main.duckdb` is created automatically.
