# Pedra Backend

## Purpose

Backend API for Pedra using FastAPI and DuckDB. Handles data model CRUD (schools, sectors, blocks, routes, users), authentication, and file-based ingestion of 3D content.

## Technologies

- Python 3.10+
- FastAPI >= 0.115 (Pydantic v2)
- SQLAlchemy 2.0 + duckdb-engine (NullPool: DuckDB allows one writer per file)
- DuckDB 1.5
- python-jose[cryptography] (JWT), bcrypt (password hashing)
- h3, pytz
- Test tooling (dev group): pytest, pytest-asyncio, httpx

## Project Layout

- `app/main.py`: FastAPI app entrypoint, static mount, CORS
- `app/database.py`: SQLAlchemy engine + session
- `app/models.py`: ORM models
- `app/schemas.py`: Pydantic request/response models
- `app/crud.py`: DB operations
- `app/sync_service.py`: imports `3dmodels/` into the DB (additive, one transaction)
- `app/problems_reader.py`: parses/normalizes `problems.json` → WKT routes
- `app/geo.py`: block location + H3 from `metadata.json` / tileset transform
- `app/api/*.py`: routers for schools/sectors/blocks/auth/sync

## Usage

```bash
cd backend
poetry install
SECRET_KEY=dev poetry run uvicorn app.main:app --host 0.0.0.0 --port 10000 --reload
```

`SECRET_KEY` is **required** — the app refuses to start without it so no deployment can ever sign tokens with a known default.

Health check: `curl http://localhost:10000/api/v1/health`

## Testing

```bash
poetry run pytest -q
```

## Configuration

- `SECRET_KEY` (required): signs JWT tokens
- `DATABASE_URL`: defaults to `<repo-root>/databases/main.duckdb`
- `MODELS_DIR`: root of the 3dmodels tree (static mount + sync); defaults to `<repo-root>/3dmodels`
- `CORS_ORIGINS`: comma-separated; defaults to localhost:5173/5174 dev origins

## Important Endpoints

- `GET /api/v1/schools`, `/sectors`, `/blocks`, `/blocks/{id}/routes` (public)
- `POST /api/v1/schools`, `/sectors`, `/blocks`, `/sync/import` (admin only)
- `POST /api/v1/auth/register`, `/auth/token`
- `GET /api/v1/health`

## Notes

- Static content is served from `/static/3dmodels/` (no auth, by design).
- `databases/main.duckdb` is derived data: delete it and re-run the sync import to rebuild. Column changes require exactly that.
- Promote an admin (user must register first): `poetry run python -m app.cli make-admin <username>`; in Docker: `docker compose exec backend python -m app.cli make-admin <username>`.
- To run with Docker, use `docker-compose.yml` in the repo root.
