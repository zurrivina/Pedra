# Config
PYTHON_BACKEND_DIR=backend
FRONTEND_DIR=frontend/mapstore

.PHONY: setup
setup:
	cd $(PYTHON_BACKEND_DIR) && poetry install
	cd $(FRONTEND_DIR) && npm install

.PHONY: run-backend
run-backend:
	cd $(PYTHON_BACKEND_DIR) && poetry run uvicorn pedra.main:app --reload --host 0.0.0.0 --port 8080

.PHONY: run-frontend
run-frontend:
	cd $(FRONTEND_DIR) && npm start

.PHONY: build-frontend
build-frontend:
	cd $(FRONTEND_DIR) && npm run build

.PHONY: clean
clean:
	rm -rf $(FRONTEND_DIR)/dist $(FRONTEND_DIR)/node_modules
	find . -type d -name "__pycache__" -exec rm -r {} +

.PHONY: all
all: setup build-frontend
