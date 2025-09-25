#!/bin/sh
set -e

echo "🔍 Iniciando en Render..."
echo "📊 PORT: $PORT"
echo "🔗 DATABASE_URL: ${DATABASE_URL:0:60}..."

# En Render, la DB debería estar en la misma red interna
# Usamos un método más simple para verificar
if [ -n "$DATABASE_URL" ]; then
    echo "🔄 Verificando conexión a la DB..."
    
    # Método 1: Usar Python/psycopg2 (más confiable)
    python3 -c "
import os
import time
import psycopg2
from urllib.parse import urlparse

db_url = os.getenv('DATABASE_URL')
print(f'🔗 Conectando a DB...')

for i in range(5):
    try:
        conn = psycopg2.connect(db_url, connect_timeout=5)
        cur = conn.cursor()
        cur.execute('SELECT 1;')
        result = cur.fetchone()
        cur.close()
        conn.close()
        print('✅ DB conectada correctamente')
        break
    except Exception as e:
        if i < 4:
            print(f'⏳ Intento {i+1}/5: {e}')
            time.sleep(3)
        else:
            print('❌ No se pudo conectar a la DB después de 5 intentos')
            print('💡 Continuando sin verificación de DB...')
"
else
    echo "❌ DATABASE_URL no configurada"
    exit 1
fi

echo "📦 Ejecutando migraciones..."
poetry run alembic upgrade head

echo "🚀 Iniciando aplicación FastAPI..."
exec poetry run gunicorn -k uvicorn.workers.UvicornWorker app.main:app --bind 0.0.0.0:$PORT --workers 1 --timeout 120