#!/bin/sh
set -e

# Esperar a la DB (adaptado para Render)
if [ -n "$RENDER" ]; then
    echo "🚀 Entorno Render detectado"
    # Parsear DATABASE_URL si es necesario
    if [ -n "$DATABASE_URL" ]; then
        # Extraer host, port, user de DATABASE_URL
        DB_HOST=$(echo $DATABASE_URL | sed 's/.*@\([^:]*\):.*/\1/')
        DB_PORT=$(echo $DATABASE_URL | sed 's/.*:\([0-9]*\)\/.*/\1/')
        DB_USER=$(echo $DATABASE_URL | sed 's/.*\/\/\([^:]*\):.*/\1/')
        
        until pg_isready -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER"; do
            echo "Esperando a PostgreSQL..."
            sleep 2
        done
    fi
else
    echo "🏠 Entorno local detectado"
    until pg_isready -h "${POSTGRES_HOST}" -p "${POSTGRES_PORT}" -U "${POSTGRES_USER}"; do
        sleep 2
    done
fi

echo "✅ DB lista, corriendo migraciones..."
poetry run alembic upgrade head

echo "🚀 Arrancando Uvicorn en puerto: ${PORT:-8080}"

# ¡IMPORTANTE! Usar $PORT en Render, 8080 en local
gunicorn -k uvicorn.workers.UvicornWorker app.main:app --bind 0.0.0.0:${PORT:-8080} --workers 1 --timeout 120