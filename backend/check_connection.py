#!/usr/bin/env python3
import os
import psycopg2
from urllib.parse import urlparse

def check_render_connection():
    db_url = os.getenv('DATABASE_URL')
    
    if not db_url:
        print("❌ DATABASE_URL no encontrada")
        return False
    
    print("🔗 DATABASE_URL encontrada")
    
    try:
        # Parsear la URL para mostrar info (sin password)
        parsed = urlparse(db_url)
        print(f"📊 Host: {parsed.hostname}")
        print(f"🚪 Port: {parsed.port}")
        print(f"👤 User: {parsed.username}")
        print(f"📁 Database: {parsed.path[1:]}")
        
        # Conectar
        conn = psycopg2.connect(db_url)
        cursor = conn.cursor()
        
        # Ejecutar consulta simple
        cursor.execute("SELECT version();")
        version = cursor.fetchone()[0]
        print(f"✅ PostgreSQL version: {version.split(',')[0]}")
        
        # Verificar que podemos hacer queries
        cursor.execute("SELECT 1;")
        result = cursor.fetchone()
        print(f"✅ Query test: SELECT 1 = {result[0]}")
        
        cursor.close()
        conn.close()
        return True
        
    except Exception as e:
        print(f"❌ Error de conexión: {e}")
        return False

if __name__ == "__main__":
    check_render_connection()