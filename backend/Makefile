export FLASK_APP = pedra.main

RELOAD=True

.PHONY: dev
dev:
	FLASK_ENV=development  DB_RELOAD=False docker compose -f docker-compose.yml up 

.PHONY: createmigration
createmigration:
	docker exec -it backend-dev-1 poetry run alembic revision --autogenerate -m "$(msg)"

.PHONY: runmigrations
runmigrations:
	docker exec -it backend-dev-1 poetry run alembic upgrade head
