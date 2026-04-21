# Pedra

## Overview

Pedra is a full-stack web platform for publishing and browsing interactive 3D climbing guides. The project includes:

- `backend/`: FastAPI + DuckDB REST API
- `frontend/`: React + Vite UI client
- `databases/`: DuckDB data store
- `3dmodels/` (user content folder, run-time)

## Architecture

- Backend exposes CRUD endpoints for schools, sectors, blocks, routes, users, and reconstruction orchestration.
- Frontend consumes backend routes and renders listings, details, and editor forms.
- File synchronization imports 3D folder hierarchy into the database.

## Tech Stack

- Python 3.10+
- FastAPI 0.104.1
- SQLAlchemy 2.0
- DuckDB 1.5.x
- pydantic 1.10.x
- React 18
- Vite 4
- react-router-dom 7
- Leaflet for mapping views; Maplibre + deck.gl planned

## Quick Start

### Backend

```bash
cd backend
poetry install
poetry shell
poetry run uvicorn app.main:app --host 0.0.0.0 --port 10000 --reload
```

Alternative (single command, no shell):

```bash
cd backend
poetry install
poetry run uvicorn app.main:app --host 0.0.0.0 --port 10000 --reload
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

### Routing

- Backend base: `http://localhost:10000/api/v1`
- Frontend base: `http://localhost:5173` (default Vite)

## Deployment

### Docker Compose (development)

```bash
docker compose up --build -d
```

This starts backend, frontend, and any services defined in `docker-compose.yml`.

### Environment Variables

- `backend/.env`:
  - `DATABASE_URL=duckdb:///./databases/main.duckdb`
  - `SECRET_KEY` for JWT
  - `ACCESS_TOKEN_EXPIRE_MINUTES=30`
  - `UPLOADS_DIR=./3dmodels`

- `frontend/.env`:
  - `VITE_API_URL=http://localhost:10000/api/v1`
  - `VITE_MAPLIBRE_API_KEY` optional for map tiles

## Service Connection

- Frontend calls backend via API endpoint variable `VITE_API_URL`.
- Authentication uses JWT flow: `/api/v1/auth/token` and localStorage in frontend.
- Sync endpoint: `POST /api/v1/sync/import` reads `UPLOADS_DIR` folder.

## Tests

- Backend: `cd backend && poetry run pytest -q`
- Frontend: `cd frontend && npm run test`
