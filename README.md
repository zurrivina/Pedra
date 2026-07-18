# Pedra

Open-source web platform for publishing and browsing interactive 3D climbing guides.

## What is Pedra?

Pedra lets climbing communities create and share 3D topos. Upload a 3D model + route data, and anyone can browse your climbing guide interactively.

- **Public access** — browse all guides without login
- **Editor mode** — login to create/edit schools, sectors, blocks
- **3D visualization** — interactive boulder models with route overlays (coming soon)

## Project structure

- `backend/` — FastAPI + DuckDB REST API
- `frontend/` — React + Vite UI client
- `3dmodels/` — user-managed 3D content (runtime)
- `databases/` — DuckDB data store

## Getting started

See [AGENTS.md](AGENTS.md) for development setup, architecture details, and conventions.

## License

[Add your license here]
