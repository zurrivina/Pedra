#!/bin/sh
set -e

echo "🔍 Iniciando aplicación en Render"
echo "📊 PORT: $PORT"

if [ -z "$DATABASE_URL" ]; then
    echo "❌ ERROR: DATABASE_URL no configurada"
    exit 1
fi

echo "⏳ Esperando a que la base de datos esté lista..."
until python check_connection.py; do
  echo "⏳ Base de datos no disponible, reintentando en 2 segundos..."
  sleep 2
done

echo "📦 Ejecutando migraciones..."
poetry run alembic upgrade head

echo "🚀 Iniciando servidor FastAPI..."
exec poetry run gunicorn -k uvicorn.workers.UvicornWorker app.main:app --bind 0.0.0.0:$PORT --workers 1 --timeout 120