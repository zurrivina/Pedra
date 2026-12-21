.PHONY: backup dev up down lint test optimize-models demo-build demo-deploy

# --- Dev servers ---
# Ctrl-C stops both: the trap kills the whole process group, backgrounded uvicorn included.
dev:
	trap 'trap - INT TERM EXIT; kill 0' INT TERM EXIT; \
	(cd backend && SECRET_KEY=dev poetry run uvicorn app.main:app --host 0.0.0.0 --port 10000 --reload) & \
	cd frontend && npm run dev

# --- Docker ---
up:
	docker compose up --build -d

down:
	docker compose down

# --- Lint ---
lint:
	cd frontend && npm run lint

# --- Tests ---
test:
	cd backend && poetry run pytest -q
	cd frontend && npx vitest run

# --- 3D assets ---
# Writes model.opt.glb next to each model.glb (env: MODEL_MAX_TRIANGLES, MODEL_TEXTURE_SIZE)
optimize-models:
	scripts/optimize-models.sh

# Static read-only demo on Cloudflare Pages (env: PAGES_PROJECT). See docs/demo-deploy.md
demo-build:
	scripts/deploy-demo.sh --build-only

demo-deploy:
	scripts/deploy-demo.sh

# --- Backup ---
# Stop the app first (DuckDB file lock); with the app running use POST /api/v1/admin/backup
backup:
	cd backend && poetry run python -m app.cli backup ../backups
