#!/bin/sh
set -e

echo "🔍 Iniciando aplicación en Render"
echo "📊 PORT: $PORT"

# Verificar DATABASE_URL
if [ -z "$DATABASE_URL" ]; then
    echo "❌ ERROR: DATABASE_URL no configurada"
    exit 1
fi

# Mostrar parte de la URL de forma compatible
echo "🔗 DATABASE_URL configurada"

# Ejecutar script Python para mostrar detalles
python3 -c "
import os
db_url = os.getenv('DATABASE_URL')
if db_url:
    print('📊 Longitud URL:', len(db_url))
    parts = db_url.split('@')
    if len(parts) > 1:
        print('🌐 Host:', parts[1])
else:
    print('❌ DATABASE_URL vacía')
"

echo "🔄 Verificando conexión a la DB..."
python3 check_connection.py

echo "📦 Ejecutando migraciones..."
poetry run alembic upgrade head

echo "🚀 Iniciando servidor FastAPI..."
exec poetry run gunicorn -k uvicorn.workers.UvicornWorker app.main:app --bind 0.0.0.0:$PORT --workers 1 --timeout 120