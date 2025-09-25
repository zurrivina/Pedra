#!/usr/bin/env python3
import os
import sys
import psycopg2
from urllib.parse import urlparse

def check_connection():
    print("=== VERIFICACIÓN DE CONEXIÓN A DB ===")
    
    db_url = os.getenv('DATABASE_URL')
    if not db_url:
        print("❌ DATABASE_URL no encontrada")
        return False
    
    try:
        # Parsear y mostrar info (sin password)
        parsed = urlparse(db_url)
        print(f"🔗 Esquema: {parsed.scheme}")
        print(f"👤 Usuario: {parsed.username}")
        print(f"🌐 Host: {parsed.hostname}")
        print(f"🚪 Puerto: {parsed.port}")
        print(f"📁 Base de datos: {parsed.path[1:]}")
        
        # Intentar conexión
        print("🔄 Conectando...")
        conn = psycopg2.connect(db_url, connect_timeout=10)
        cursor = conn.cursor()
        
        # Verificaciones
        cursor.execute("SELECT current_user, current_database();")
        user, db = cursor.fetchone()
        print(f"✅ Conectado como: {user}")
        print(f"✅ Base de datos: {db}")
        
        cursor.execute("SELECT version();")
        version = cursor.fetchone()[0].split(',')[0]
        print(f"✅ {version}")
        
        cursor.close()
        conn.close()
        print("🎉 ¡Conexión exitosa!")
        return True
        
    except Exception as e:
        print(f"❌ Error de conexión: {e}")
        return False

if __name__ == "__main__":
    success = check_connection()
    sys.exit(0 if success else 1)