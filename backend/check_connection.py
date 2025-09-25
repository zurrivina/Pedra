#!/usr/bin/env python3
import os
import psycopg2

def check_connection():
    db_url = os.getenv('DATABASE_URL')
    if not db_url:
        print("❌ DATABASE_URL no configurada")
        return False
    
    print(f"🔗 URL: {db_url.split('@')[0]}...@{db_url.split('@')[1]}")
    
    try:
        conn = psycopg2.connect(db_url)
        cursor = conn.cursor()
        
        # Verificar usuario y base de datos
        cursor.execute("SELECT current_user, current_database();")
        user, database = cursor.fetchone()
        print(f"✅ Conectado como: {user}")
        print(f"✅ Base de datos: {database}")
        
        # Verificar que tenemos permisos
        cursor.execute("SELECT 1;")
        print("✅ Permisos de lectura OK")
        
        cursor.close()
        conn.close()
        return True
        
    except Exception as e:
        print(f"❌ Error: {e}")
        return False

if __name__ == "__main__":
    check_connection()