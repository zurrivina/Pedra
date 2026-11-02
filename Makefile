.PHONY: dev up down lint test optimize-models demo-upload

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

# Demo deploy: user-less DB + model.opt.glb to Cloudflare R2 (env: R2_BUCKET). See docs/demo-deploy.md
demo-upload:
	scripts/upload-demo.sh
