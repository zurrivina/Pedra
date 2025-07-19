#!/bin/sh
poetry run alembic upgrade head
exec uvicorn pedra.main:app --host 0.0.0.0 --port 5000