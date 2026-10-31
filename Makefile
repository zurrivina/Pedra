.PHONY: install dev up down build lint test test-fe test-be optimize-models clean

# --- Install ---
install:
	cd backend && poetry install
	cd frontend && npm install

# --- Dev servers ---
dev:
	cd backend && SECRET_KEY=dev poetry run uvicorn app.main:app --host 0.0.0.0 --port 10000 --reload &
	cd frontend && npm run dev

# --- Docker ---
# Prefer compose v2 (plugin); fall back to standalone docker-compose (v1)
up:
	docker compose up --build -d || docker-compose up --build -d

down:
	docker compose down || docker-compose down

# --- Build ---
build:
	cd frontend && npm run build

# --- Lint ---
lint:
	cd frontend && npm run lint

# --- Tests ---
test: test-be test-fe

test-be:
	cd backend && poetry run pytest -q

test-fe:
	cd frontend && npx vitest run

# --- 3D assets ---
# Writes model.opt.glb next to each model.glb (env: MODEL_MAX_TRIANGLES, MODEL_TEXTURE_SIZE)
optimize-models:
	scripts/optimize-models.sh

# --- Cleanup ---
clean:
	rm -rf frontend/node_modules frontend/dist
