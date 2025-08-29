# Config
PYTHON_BACKEND_DIR=backend
FRONTEND_DIR=frontend

.PHONY: setup
setup:
	cd $(PYTHON_BACKEND_DIR) && poetry install
	cd $(FRONTEND_DIR) && npm install

.PHONY: start
start: setup
	docker compose up --build


.PHONY: backend-only
backend-only:
	docker compose up -d db
	docker compose up backend

.PHONY: backend-detached
backend-detached:
	docker compose up -d db backend

.PHONY: migration
migration:
ifndef msg
	$(error Debes pasar un mensaje con 'make migration msg="Texto de la migración"')
endif
	docker compose exec backend poetry run alembic revision --autogenerate -m "$(msg)"
	docker compose exec backend poetry run alembic upgrade head

.PHONY: downgrade
downgrade:
	docker compose exec backend poetry run alembic downgrade -1

.PHONY: shell
shell:
	docker compose exec backend poetry run python

.PHONY: db-shell
db-shell:
	docker compose exec db psql -U pedra -d pedra

.PHONY: stop
stop:
	docker compose down

.PHONY: logs
logs:
	docker compose logs -f backend

.PHONY: status
status:
	docker compose ps

# Reset completo de la base de datos
.PHONY: db-reset
db-reset:
	docker compose exec db psql -U postgres -c "DROP DATABASE IF EXISTS pedra;"
	docker compose exec db psql -U postgres -c "CREATE DATABASE pedra;"
	docker compose exec backend poetry run alembic upgrade head

# Reset completo de Alembic (elimina historial)
.PHONY: alembic-reset
alembic-reset:
	rm -rf alembic/versions/*
	docker compose exec backend poetry run alembic stamp base
	docker compose exec backend poetry run alembic revision --autogenerate -m "initial"
	docker compose exec backend poetry run alembic upgrade head

# Reset total (base de datos + alembic)
.PHONY: full-reset
full-reset: db-reset alembic-reset

# Limpiar volúmenes de docker
.PHONY: docker-clean
docker-clean:
	docker compose down -v
	docker system prune -f