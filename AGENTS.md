# Pedra

> Full-stack platform for interactive 3D climbing guides.
> Backend: FastAPI + DuckDB + SQLAlchemy │ Frontend: React 18 + Vite 8 + TypeScript 5

## Quick commands

```bash
# Backend (run from repo root; SECRET_KEY is required — app fails fast without it)
cd backend && poetry install && SECRET_KEY=dev poetry run uvicorn app.main:app --host 0.0.0.0 --port 10000 --reload
cd backend && poetry run pytest -q          # tests

# Frontend
cd frontend && npm install && npm run dev   # dev server on :5173
cd frontend && npm run build                # tsc --noEmit + vite build
cd frontend && npm run lint                 # eslint --max-warnings 0
cd frontend && npm run test                 # vitest

# Makefile shortcuts
make dev      # both dev servers (backend :10000, frontend :5173)
make test     # backend + frontend tests
make lint     # frontend eslint

# Docker (dev)
docker compose up --build -d

# Production (Caddy + TLS in front of one uvicorn worker; needs SECRET_KEY and DOMAIN in .env)
docker compose -f docker-compose.prod.yml up --build -d
make backup   # DB copy into backups/ (app stopped); with the app running: POST /api/v1/admin/backup
```

CI runs backend pytest, frontend lint/test/build and a docker compose smoke
test (health + schools endpoints) on every push/PR (`.github/workflows/ci.yml`).
It also runs a gitleaks secret scan over the full history, and pytest and the
Vite build fail on any warning.

**Contribution policy:** `main` changes only through PRs merged by the owner
after a fully green CI. GitHub Free + private repo cannot enforce this
server-side; the versioned `.githooks/pre-push` blocks direct pushes to `main`
(enable per clone with `git config core.hooksPath .githooks`).

## Architecture

- **`backend/app/`** – entrypoint `main.py:app`, routers in `api/{auth,schools,sectors,blocks,sync}.py`, models in `models.py`, schemas in `schemas.py`, CRUD in `crud.py`, sync logic in `sync_service.py`, `problems_reader.py` for parsing problems.json, `geo.py` for block centroid derivation
- **`frontend/src/`** – `App.tsx` renders `components/MapShell.tsx` inside an `ErrorBoundary` (full-screen map shell: H3 hexel navigation + 3D terrain map, login/admin bar, sync overlay panels, collapsible left `components/InfoPanel.tsx`: a single tree schools → sectors → blocks → routes that expands in place, open rows derived from `selected`); `services/api.ts` (raw `fetch()` calls), `context/AuthContext.tsx`, `hooks/useAuth.ts`, `map/modelLayer.ts` (custom MapLibre layer for 3D model + route rendering)
- **`3dmodels/`** – user content: `{school}/{sector}/{block}/{model.glb, problems.json, metadata.json}`
- **`databases/`** – `main.duckdb` (auto-created, gitignored)
- **`docker-compose.prod.yml`** + `frontend/Dockerfile` / `frontend/Caddyfile` – production stack: Caddy builds the Vite bundle (`VITE_API_URL=/api/v1`), gets a Let's Encrypt cert for `DOMAIN` (`localhost` = Caddy's local CA), sets HSTS/CSP, proxies `/api/*` to the backend and serves GLBs straight from the `3dmodels` volume (read-only). Backend runs **one** uvicorn worker (DuckDB single writer) with `--proxy-headers` trusted only from Caddy's fixed IP `172.28.0.10`; Python-based healthcheck, Caddy waits for it

## Key conventions & gotchas

- **DuckDB + SQLAlchemy**: models in `models.py` declare `ForeignKey` columns only, no `relationship()` — DuckDB does not support them; parent names are denormalised (`school_name`, `sector_name`) and filled by CRUD.
- **DuckDB access**: connections use `NullPool` and `get_db` holds a process-wide lock for the whole session — DuckDB cannot handle concurrent attaches, so DB sessions are serialized by design.
- **Geometry**: stored as WKT strings in `geometry` column.
- **MODELS_DIR**: env var, defined once in `database.py` (default `<repo>/3dmodels`); used by the `/static/3dmodels` mount and sync. Docker sets `/app/3dmodels`; a warning is logged if it is missing. Other env vars: `DATABASE_URL` (default `<repo>/databases/main.duckdb`; compose sets its own) and `VITE_API_URL` (read from `frontend/.env`, default `http://localhost:10000/api/v1`). `.env.example` lists only what compose reads from `.env` (`SECRET_KEY`, `CORS_ORIGINS`, `DOMAIN` for the prod compose). `BACKUP_DIR` (default `<repo>/backups`, gitignored) is where backups land. `VITE_DATA_URL` (build time) switches the frontend to the static read-only demo: GETs read `${VITE_DATA_URL}/<api path>.json` exported by `scripts/export_static.py`, Login is hidden (`make demo-deploy`, `docs/demo-deploy.md`).
- **Sync**: `POST /api/v1/sync/import` scans `3dmodels/` hierarchy, reads each block's `problems.json`, upserts — files are the source of truth: existing routes/blocks are refreshed in place (mutable fields, location, H3) instead of being duplicated, and schools/sectors/blocks whose directory is gone are deleted with their routes (a rename is delete + create; counts in the response's `deleted`). A missing or block-less `MODELS_DIR` aborts with 400 and deletes nothing (unmounted volume guard). Only the hierarchical `{school}/{sector}/{block}/` layout is supported. Directory names → title-cased names (underscores → spaces).
- **Block centroid**: `geo.py` derives it from `metadata.json` (anchor) or the tileset transform (ECEF → WGS84, iterative); there is no `.splat` fallback (`splat_reader.py` was removed as dead code).
- **Problems CRUD** (admin only, `api/routes.py`): `POST /blocks/{id}/routes` (201), `PATCH /routes/{id}` (rename allowed), `DELETE /routes/{id}` (204). Each write goes to the block's `problems.json` first (atomic, via `model_files.py`; unknown keys/order kept, edited entries use `length`), then the DB, so `/sync/import` afterwards is a no-op. Errors: 404 unknown block/route, 409 duplicate name in block, 422 bad body, 400 invalid/escaping `model_path`.
- **Auth**: JWT stored in localStorage as `pedra_access_token`. OAuth2PasswordBearer with form‑encoded login. `SECRET_KEY` is read from env and the app **fails fast** if unset — set `SECRET_KEY=dev` for local development. Registration is open, but only admins (`users.is_admin`) can write: `get_current_admin` (403 "Admin privileges required") guards `/sync/import` and the problem/transform write endpoints. Schools/sectors/blocks have no create endpoints: they come only from sync; inactive users get 401. `GET /auth/me` returns the current user. Passwords: 8+ chars, max 72 UTF-8 bytes (bcrypt). Promote a user (who must register first) with `cd backend && poetry run python -m app.cli make-admin <username>`, or in Docker `docker compose exec backend python -m app.cli make-admin <username>`. `lifespan` runs an idempotent `ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin` for existing DBs — users are not rebuildable, never delete the DB to change a column.
- **Health**: `GET /api/v1/health` runs `SELECT 1`; returns 200 `{"status": "ok"}` or 503 `{"status": "db_unavailable"}`.
- **Backups**: `backup_database` (`database.py`) checkpoints the WAL and copies the DB to `<BACKUP_DIR>/main-<timestamp>.duckdb`. `POST /api/v1/admin/backup` (admin) works while the app runs; `python -m app.cli backup <dir>` / `make backup` only with the app stopped (DuckDB file lock is per process). Restore = stop the app, copy a backup over `databases/main.duckdb`.
- **Login rate limit**: `POST /auth/token` keeps an in-memory per-client-IP list of failed logins; 10 failures per 60 s -> 429. Per process (fine with one worker), reset on restart. The client IP comes from `X-Forwarded-For` via Caddy in prod.
- **Tests**: Backend overrides `DATABASE_URL=duckdb:///:memory:` at module top. Frontend uses vitest + jsdom, setup in `src/test/setup.ts`.
- **TypeScript strict**: `noUnusedLocals`, `noUnusedParameters` are errors – remove unused imports/vars.
- **CORS**: origins come from `CORS_ORIGINS` (comma-separated; default `localhost:5173/5174`) – set it when the dev server port or deploy origin changes; compose passes it through from `.env` (default `http://localhost:5173`).

## Status

**Current phase:** 6 – Deployment & Production (in progress)

| Phase | Name | Status |
|-------|------|--------|
| 1 | Foundation (Backend Core) | ✅ Done |
| 2 | Frontend Setup | ✅ Done |
| 3 | File Synchronization | ✅ Done |
| 4 | 3D Visualization | ✅ Done |
| 5 | Airflow Integration | 📋 Future |
| 6 | Deployment & Production | 🚧 In progress (prod compose, backups, health, login limit done; deploy + smoke test + uptime check left) |

## Public vs protected routes

- **Public** (no auth): `/` map browsing (schools/sectors/blocks + Info panel), register/login panel, list/detail APIs
- **Protected** (admin required; non-admin gets 403): sync import via the admin top bar, shown only when `isAdmin` (from `GET /auth/me`, loaded by `AuthContext`)
- **Authenticated** (any logged-in user): `GET /auth/me`

## 3D Visualization stack

- **MapLibre GL JS** for 2D maps (replaced Leaflet)
- **three.js** for 3D rendering — custom MapLibre custom layer in `frontend/src/map/modelLayer.ts` (terrain-anchored GLB + WKT route lines, one model at a time)
- **H3 hexel navigation** (in `frontend/src/map/mapData.ts`) — `resForZoom(zoom, lat)` picks the H3 resolution whose `cellWidthPx` is closest (log-ratio) to `TARGET_CELL_PX = 48` px at the map-center latitude; resolution bands via `resBand`: 15-13 -> blocks, 12-11 -> sectors, <=10 -> schools; each entity (school/sector/block) renders as ONE merged MultiPolygon (`cellsToMultiPolygon`): `groupCells` collects the entity's cells and `joinCells` links disconnected parts with the shortest `gridPathCells` path (Prim-style; skipped if h3 throws), so path cells are clickable too; one label per entity, clicking a cell opens the hexel menu. Picking an entity flies to the next level: `cameraForBounds` over its children, zoom clamped to at least `minZoomForBand(nextBand, lat)` (school -> sectors, sector/block -> blocks)
- **Terrain style** — PNOA ortofoto raster basemap (IGN WMTS over https) + Mapterhorn DEM (source type `raster-dem`, tiles from `https://tiles.mapterhorn.com/tilejson.json`, no hillshade layer) + sky; `terrain: { exaggeration: 1 }`, `maxPitch: 90`
- **`.glb` tiles** in `3dmodels/{school}/{sector}/{block}/tiles/` hierarchy
- **Routes**: WKT LINESTRINGZ format, converted to local metres (east/+x, up/+y, north/-z — glTF convention, same as the GLB exporter's (e, u, -n))
  relative to the block centroid when the model loads — placement itself happens per
  frame in `render()`
- **Layers**: `map.addLayer` must run inside `map.on('load')` (MapLibre throws otherwise)
- **Loaders**: one shared `GLTFLoader` with `MeshoptDecoder` registered (handles
  `model.opt.glb`, WebP textures are native). Draco/KTX2 are NOT registered:
  `mens/principal/{placas,biplano}` tiles use them and need their decoders (served
  locally) before they load. `GET /blocks/{id}/model` serves `model.opt.glb` when present,
  else the first `*.glb`. The layer renders on demand (no `triggerRepaint` loop)
- **Asset pipeline**: never edit `model.glb` (except the `pedra_transform` node, see Model transform); `make optimize-models` (`scripts/optimize-models.sh`)
  writes a compressed `model.opt.glb` next to every block's `model.glb` (output is gitignored,
  gltf-transform runs via `npx`, no package.json dependency). Budget per block via env:
  `MODEL_MAX_TRIANGLES` (default 100000) and `MODEL_TEXTURE_SIZE` (default 1024 px); meshopt
  geometry + WebP texture. Elefante: 15.6 MB -> 1.13 MB, 500k -> 100k triangles, 4096 -> 1024 px.
  Planned: the site admin will be able to change this budget from the web UI (today env only).
  Follow-up: LOD / tile streaming is not implemented
- **Model transform**: per-block placement stored in the block's `metadata.json` (file = source of truth, no DB column): `"transform": {"translate": [east_m, up_m, north_m], "rotate": [x_deg, y_deg, z_deg], "scale": s}` (uniform scale, finite, `s > 0`; missing key = identity). `GET /blocks/` and `GET /blocks/{id}` return it as `transform` (`null` when absent/unreadable); `PUT /blocks/{id}/transform` (admin) writes it atomically via `model_files.py`, keeping other metadata keys, and **bakes it into the block's .glb files** (`glb.py`: every top-level `*.glb`, else the root tile): one root node `pedra_transform` gets the matrix `T(-0.5)·M·T(0.5)` (conjugated by the frontend's `ALT_OFFSET`, keep both in sync) and the old roots as children; only the JSON chunk changes, saving again replaces the matrix, identity undoes it. So static deploys need nothing extra. The frontend does not apply `block.transform` on load; the adjust preview applies `M_new·M_saved⁻¹`, and the model URL carries `?v=<transform>` against stale caches. `optimize-models.sh` passes `--flatten false --join false` to keep the node (it comes out as TRS; the next bake replaces it with `matrix`). `scripts/bake_transforms.py` is the one-off migration for transforms saved before baking. Only the model moves — routes, centroid and H3 are untouched
- **Zoom**: map `maxZoom` is fixed at 23 so users can get close to the model; 24 crashes MapLibre (pitched 256 px raster tiles load at zoom + 2, tile z is capped at 25)
- **Altitudes**: the model is anchored at ground (local y=0) and route vertices use
  `alt - min(route altitudes)` — the basemap is a flat sea-level plane, so
  absolute GPS heights (~87 m) would float everything near the horizon and
  break zooming
- **Materials**: forced `THREE.DoubleSide` — the placement matrix mirrors
  (determinant < 0), which inverts winding and would cull front faces
