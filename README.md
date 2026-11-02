# Pedra

Open-source web platform for publishing and browsing interactive 3D climbing guides.

## What is Pedra?

Pedra lets climbing communities create and share 3D topos. Put a 3D model + route data under `3dmodels/`, import it, and anyone can browse your climbing guide interactively.

- **Public access** — browse all guides without login
- **Admin mode** — admins create schools, sectors, blocks and run the import
- **3D visualization** — boulder models with route line overlays
- **Spatial index** — H3 hex maps of blocks across schools

## Project structure

- `backend/` — FastAPI + DuckDB REST API
- `frontend/` — React + Vite UI client (MapLibre + three.js viewer)
- `3dmodels/` — user-managed 3D content (untracked, runtime)
- `databases/` — DuckDB data store (routes/blocks rebuild via `POST /api/v1/sync/import`; users do not)

## Getting started

See [AGENTS.md](AGENTS.md) for development setup, architecture details, and conventions.

## License

AGPL-3.0 — see [LICENSE](LICENSE).
