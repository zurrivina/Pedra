#!/bin/sh
set -e

until pg_isready -h "${POSTGRES_HOST}" -p "${POSTGRES_PORT}" -U "${POSTGRES_USER}"; do
  sleep 2
done

echo "✅ DB lista, corriendo migraciones..."
poetry run alembic upgrade head

echo "🚀 Arrancando Uvicorn..."
gunicorn -k uvicorn.workers.UvicornWorker app.main:app --bind 0.0.0.0:8080 --workers 4