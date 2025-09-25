#!/bin/sh
set -e

echo "🔍 Iniciando aplicación en Render"
echo "=== DEBUG INFO ==="
echo "PORT: $PORT"
echo "DATABASE_URL: ${DATABASE_URL:0:60}..."
echo "PWD: $(pwd)"
echo "LS: $(ls -la)"
echo "=================="
# Verificación rápida de la URL
if [ -z "$DATABASE_URL" ]; then
    echo "❌ ERROR: DATABASE_URL no configurada"
    exit 1
fi

# Verificar que estamos usando el usuario correcto
if echo "$DATABASE_URL" | grep -q "postgresql://postgres:"; then
    echo "❌ ERROR: Estás usando el usuario 'postgres' en lugar de 'pedra'"
    echo "💡 Corrige la DATABASE_URL en Render Dashboard"
    exit 1
fi

echo "✅ DATABASE_URL configurada correctamente"

# Verificación de conexión simple y directa
echo "🔄 Verificando conexión a la DB..."
python3 check_connection.py

echo "📦 Ejecutando migraciones..."
poetry run alembic upgrade head

echo "🚀 Iniciando servidor FastAPI..."
exec poetry run gunicorn -k uvicorn.workers.UvicornWorker app.main:app --bind 0.0.0.0:$PORT --workers 1 --timeout 120