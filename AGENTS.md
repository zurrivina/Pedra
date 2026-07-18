# Pedra

> Full-stack platform for interactive 3D climbing guides.
> Backend: FastAPI + DuckDB + SQLAlchemy │ Frontend: React 18 + Vite 4 + TypeScript 5

## Quick commands

```bash
# Backend (run from repo root)
cd backend && poetry install && poetry run uvicorn app.main:app --host 0.0.0.0 --port 10000 --reload
cd backend && poetry run pytest -q          # tests

# Frontend
cd frontend && npm install && npm run dev   # dev server on :5173
cd frontend && npm run build                # tsc --noEmit + vite build
cd frontend && npm run lint                 # eslint --max-warnings 0
cd frontend && npm run test                 # vitest

# Docker
docker compose up --build -d
```

## Architecture

- **`backend/app/`** – entrypoint `main.py:app`, routers in `api/{auth,schools,sectors,blocks,sync}.py`, models in `models.py`, schemas in `schemas.py`, CRUD in `crud.py`, sync logic in `sync_service.py`, `problems_reader.py` for parsing problems.json
- **`frontend/src/`** – `App.tsx` routes, `services/api.ts` (raw `fetch()` calls), `context/AuthContext.tsx`, `hooks/useAuth.ts`, `components/ProtectedRoute.tsx`, pages in `pages/`
- **`3dmodels/`** – user content: `{school}/{sector}/{block}/{model.glb, routes.parquet, metadata.json}` or flat `{school}/problems.json`
- **`databases/`** – `main.duckdb` (auto-created, gitignored)

## Key conventions & gotchas

- **DuckDB + SQLAlchemy**: `USE_POSTGRES=false` (default). SQLAlchemy `relationship()` defs are conditionally gated behind `USE_POSTGRES=true` — DuckDB does not support them.
- **Geometry**: stored as WKT strings in `geometry` column.
- **Sync**: `POST /api/v1/sync/import` scans `3dmodels/` hierarchy, reads `routes.parquet` or `problems.json`, creates DB entries. Supports both flat (`{school}/problems.json`) and hierarchical layouts. Directory names → title-cased names (underscores → spaces).
- **Auth**: JWT stored in localStorage as `pedra_access_token`. OAuth2PasswordBearer with form‑encoded login. `SECRET_KEY` hardcoded (`"your-secret-key"`) in `auth.py` – set via env in production.
- **Tests**: Backend overrides `DATABASE_URL=duckdb:///:memory:` at module top. Frontend uses vitest + jsdom, setup in `src/test/setup.ts`.
- **TypeScript strict**: `noUnusedLocals`, `noUnusedParameters` are errors – remove unused imports/vars.
- **CORS**: allows `localhost:5173/5174` only – add new origins when dev server port changes.

## Status

**Current phase:** 3 – File Synchronization (complete)

| Phase | Name | Status |
|-------|------|--------|
| 1 | Foundation (Backend Core) | ✅ Done |
| 2 | Frontend Setup | ✅ Done |
| 3 | File Synchronization | ✅ Done |
| 4 | 3D Visualization | 📋 Future |
| 5 | Airflow Integration | 📋 Future |
| 6 | Deployment & Production | 📋 Future |

## Public vs protected routes

- **Public** (no auth): school/sector/block list/detail, register, login
- **Protected** (auth required): create forms, sync import
