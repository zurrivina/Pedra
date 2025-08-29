import os
import json
import logging
from uuid import uuid4
from math import atan2, sqrt, sin, cos, radians, degrees
import numpy as np
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.models.block import Block
from app.models.problem import Problem

logger = logging.getLogger(__name__)
logging.basicConfig(level=logging.INFO) 

BASE_PATH = "/files/3DTiles"

def ecef_to_geodetic(x, y, z):
    """Convierte coordenadas ECEF a (lat, lon, alt) WGS84."""
    # WGS84 ellipsoid constants:
    a = 6378137.0           # semieje mayor
    e2 = 6.69437999014e-3   # excentricidad²

    lon = atan2(y, x)
    p = sqrt(x**2 + y**2)
    lat = atan2(z, p * (1 - e2))  # aproximación inicial

    for _ in range(5):  # Newton-Raphson
        N = a / sqrt(1 - e2 * (sin(lat) ** 2))
        alt = p / cos(lat) - N
        lat = atan2(z, p * (1 - e2 * N / (N + alt)))

    return degrees(lat), degrees(lon), alt


def get_center_from_tileset(tileset_path: str):
    """Lee un tileset.json de Cesium ion y devuelve (lon, lat) a partir de la traslación de la transform."""
    try:
        with open(tileset_path, "r") as f:
            data = json.load(f)

        # Tomar la traslación directamente (últimos 4 valores de la matriz transform)
        transform = data["root"]["transform"]
        tx, ty, tz, _ = transform[-4:]  # x, y, z, w=1

        # Convertir de ECEF -> WGS84 geodésicas
        lat, lon, _ = ecef_to_geodetic(tx, ty, tz)

        # PostGIS requiere POINT(lon lat)
        return lon, lat

    except Exception as e:
        logger.error(f"Error leyendo {tileset_path}: {e}")
        return 0.0, 0.0


async def sync_blocks_from_files(db: AsyncSession):
    """Lee los subdirectorios de 3DTiles y crea/actualiza bloques en la DB con todos los atributos."""
    if not os.path.exists(BASE_PATH):
        logger.info(f"No existe la ruta {BASE_PATH}")
        return []

    dirs = [d for d in os.listdir(BASE_PATH) if os.path.isdir(os.path.join(BASE_PATH, d))]
    logger.info(f"Dirs encontrados: {dirs}")

    # Bloques existentes en DB (dict {name: Block})
    existing_blocks = {
        block.name: block for block in (await db.execute(select(Block))).scalars().all()
    }

    procesados = []
    for dirname in dirs:
        tileset_path = os.path.join(BASE_PATH, dirname, "tileset.json")
        if os.path.exists(tileset_path):
            lon, lat = get_center_from_tileset(tileset_path)
        else:
            logger.warning(f"No se encontró tileset.json en {dirname}, asignando (0,0)")
            lon, lat = 0.0, 0.0

        if dirname in existing_blocks:
            # --- Actualizar ---
            block = existing_blocks[dirname]
            block.point = f"SRID=4326;POINT({lon} {lat})"
            logger.info(f"Actualizado bloque existente: {dirname}")
        else:
            # --- Crear nuevo ---
            block = Block(
                id=uuid4(),
                name=dirname,
                point=f"SRID=4326;POINT({lon} {lat})"
            )
            db.add(block)
            logger.info(f"Agregado nuevo bloque: {dirname}")

        procesados.append(dirname)

    await db.commit()
    logger.info(f"Procesados (creados/actualizados): {procesados}")
    return procesados


async def sync_problems_from_files(db: AsyncSession, existing_blocks: dict):
    """
    Recorre cada carpeta de 3DTiles y, si existe un problems.json,
    crea problemas asociados al bloque correspondiente.
    
    :param existing_blocks: dict {name: Block} para relacionar carpeta con bloque
    """
    nuevos = []

    for dirname, block in existing_blocks.items():
        problems_path = os.path.join(BASE_PATH, dirname, "problems.json")

        if not os.path.exists(problems_path):
            continue

        try:
            with open(problems_path, "r") as f:
                problems_data = json.load(f)

            for item in problems_data:
                name = item.get("nombre")
                grade = item.get("grado")
                sitstart = item.get("sitstart")
                longitud = item.get("longitud")
                altura = item.get("altura")
                if not name:
                    continue

                problem = Problem(
                    id=uuid4(),
                    name=name,
                    block_id=block.id,
                    grade=grade,
                    sitstart=sitstart,
                    longitud=longitud,
                    altura=altura,
                    block_name=block.name
                )
                db.add(problem)
                nuevos.append(name)

            logger.info(f"Problemas añadidos para bloque {dirname}: {nuevos}")

        except Exception as e:
            logger.error(f"Error leyendo problems.json en {dirname}: {e}")

    if nuevos:
        await db.commit()

    return nuevos

async def update_all(db: AsyncSession):
    """
    Actualiza todos los bloques y problemas leyendo los directorios de 3DTiles.
    Primero actualiza/crea los bloques y luego los problemas asociados.
    """
    # --- Actualizar/crear bloques ---
    bloques_creados_actualizados = await sync_blocks_from_files(db)

    # --- Traer todos los bloques existentes actualizados ---
    existing_blocks = {
        block.name: block for block in (await db.execute(select(Block))).scalars().all()
    }

    # --- Actualizar/crear problemas ---
    problemas_creados = await sync_problems_from_files(db, existing_blocks)

    return {
        "blocks_processed": list(existing_blocks.keys()),
        "blocks_created_or_updated": bloques_creados_actualizados,
        "problems_created": problemas_creados
    }
