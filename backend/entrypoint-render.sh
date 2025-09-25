#!/bin/sh
set -e

# En Render, la DB ya está configurada via DATABASE_URL
# pero mantenemos la verificación para desarrollo local
if [ "$RENDER" = "true" ]; then
    echo "🚀 Entorno Render detectado"
    # Render ya provee la DB lista, pero verificamos
    until pg_isready -h $POSTGRES_HOST -p $POSTGRES_PORT -U $POSTGRES_USER; do
        sleep 2
    done
else
    echo "🏠 Entorno local detectado"
    # Tu configuración local original
    until pg_isready -h "${POSTGRES_HOST}" -p "${POSTGRES_PORT}" -U "${POSTGRES_USER}"; do
        sleep 2
    done
fi

echo "✅ DB lista, corriendo migraciones..."
poetry run alembic upgrade head

echo "🚀 Arrancando Uvicorn..."

# En Render usa $PORT, local usa 8080
if [ "$RENDER" = "true" ]; then
    echo "📡 Usando puerto: $PORT"
    gunicorn -k uvicorn.workers.UvicornWorker app.main:app --bind 0.0.0.0:$PORT --workers 1
else
    echo "💻 Usando puerto: 8080"
    gunicorn -k uvicorn.workers.UvicornWorker app.main:app --bind 0.0.0.0:8080 --workers 4
fi