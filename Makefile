.PHONY: install dev dev-fe dev-be up down build lint test test-fe test-be clean

# --- Install ---
install: install-fe install-be

install-fe:
	cd frontend && npm install

install-be:
	cd backend && poetry install

# --- Dev servers ---
dev: dev-be dev-fe

dev-fe:
	cd frontend && npm run dev

dev-be:
	cd backend && poetry run uvicorn app.main:app --host 0.0.0.0 --port 10000 --reload

# --- Docker ---
up:
	docker compose up --build -d

down:
	docker compose down

# --- Build ---
build-fe:
	cd frontend && npm run build

# --- Lint & Typecheck ---
lint:
	cd frontend && npm run lint

# --- Tests ---
test: test-fe test-be

test-fe:
	cd frontend && npm run test

test-be:
	cd backend && poetry run pytest -q

# --- Cleanup ---
clean:
	rm -rf frontend/node_modules frontend/dist
	cd backend && poetry cache clear --all . -n 2>/dev/null; true
