import os
import json
import logging
from uuid import uuid4
from math import atan2, sqrt, sin, cos, radians, degrees
import numpy as np

from shapely.geometry import Point, MultiPoint, Polygon
from shapely.ops import unary_union
from shapely.wkt import dumps as wkt_dumps
from geoalchemy2.shape import from_shape

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from geoalchemy2 import WKTElement 
from shapely.wkt import loads as wkt_loads
import sqlalchemy as sa


from app.models.school import School
from app.models.sector import Sector
from app.models.block import Block
from app.models.problem import Problem


logger = logging.getLogger(__name__)
logging.basicConfig(level=logging.DEBUG) 


config_path = os.path.abspath(
    os.path.join(os.path.dirname(__file__), '..', '..', 'config.json')
)
with open(config_path, "r") as f:
    data = json.load(f)
    BASE_PATH = data["modelsdir"]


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

def calculate_convex_hull_area(points: list, buffer_meters: float = 5):
    """
    Recibe lista de shapely Points en coordenadas WGS84 (lon, lat),
    calcula convex hull y agrega buffer en metros.
    Maneja casos con 1, 2 o más puntos.
    """
    if not points:
        return None

    # Caso con 1 punto: crear un círculo alrededor del punto
    if len(points) == 1:
        point = points[0]
        # Convertir buffer de metros a grados aprox
        buffer_deg = buffer_meters / 111320  # 1 grado ≈ 111.32 km
        circle = point.buffer(buffer_deg, resolution=16)  # 16 segmentos para el círculo
        return circle

    # Caso con 2 puntos: crear un rectángulo alrededor de la línea
    elif len(points) == 2:
        p1, p2 = points
        # Calcular dirección y perpendicular
        dx = p2.x - p1.x
        dy = p2.y - p1.y
        
        # Normalizar y calcular perpendicular
        length = sqrt(dx**2 + dy**2)
        if length > 0:
            dx /= length
            dy /= length
        else:
            # Puntos coincidentes, tratar como 1 punto
            buffer_deg = buffer_meters / 111320
            return p1.buffer(buffer_deg, resolution=16)
        
        # Vector perpendicular (rotar 90 grados)
        perp_dx = -dy
        perp_dy = dx
        
        # Convertir buffer de metros a grados
        buffer_deg = buffer_meters / 111320
        
        # Calcular los 4 puntos del rectángulo
        p1_left = Point(p1.x + perp_dx * buffer_deg, p1.y + perp_dy * buffer_deg)
        p1_right = Point(p1.x - perp_dx * buffer_deg, p1.y - perp_dy * buffer_deg)
        p2_left = Point(p2.x + perp_dx * buffer_deg, p2.y + perp_dy * buffer_deg)
        p2_right = Point(p2.x - perp_dx * buffer_deg, p2.y - perp_dy * buffer_deg)
        
        # Crear polígono del rectángulo
        rectangle = Polygon([p1_left, p2_left, p2_right, p1_right, p1_left])
        return rectangle

    # Caso con 3 o más puntos: convex hull normal
    else:
        multipoint = MultiPoint(points)
        hull = multipoint.convex_hull
        
        # Aplicar buffer
        buffer_deg = buffer_meters / 111320
        buffered_hull = hull.buffer(buffer_deg)
        return buffered_hull

async def sync_schools_from_files(db: AsyncSession):
    """Crea/actualiza escuelas según subdirectorios de BASE_PATH."""
    if not os.path.exists(BASE_PATH):
        print(f"No existe la ruta {BASE_PATH}")
        return []

    dirs = [d for d in os.listdir(BASE_PATH) if os.path.isdir(os.path.join(BASE_PATH, d))]

    existing_schools = {
        school.name: school for school in (await db.execute(select(School))).scalars().all()
    }

    procesados = []
    for dirname in dirs:
        if dirname in existing_schools:
            school = existing_schools[dirname]
            print(f"Escuela existente: {dirname}")
        else:
            school = School(id=uuid4(), name=dirname)
            db.add(school)
            print(f"Escuela agregada: {dirname}")
        procesados.append(dirname)

    await db.commit()
    return procesados


async def sync_sectors_from_files(db: AsyncSession):
    """Crea/actualiza sectores según subdirectorios dentro de cada escuela."""
    existing_schools = {
        school.name: school for school in (await db.execute(select(School))).scalars().all()
    }
    existing_sectors = {
        sector.name: sector for sector in (await db.execute(select(Sector))).scalars().all()
    }

    procesados = []
    for school_name, school in existing_schools.items():
        school_path = os.path.join(BASE_PATH, school_name)
        sector_dirs = [d for d in os.listdir(school_path) if os.path.isdir(os.path.join(school_path, d))]

        for sector_name in sector_dirs:
            if sector_name in existing_sectors:
                sector = existing_sectors[sector_name]
                print(f"Sector existente: {sector_name}")
            else:
                sector = Sector(id=uuid4(), name=sector_name, school_id=school.id)
                db.add(sector)
                print(f"Sector agregado: {sector_name}")
            procesados.append(sector_name)

    await db.commit()
    return procesados


async def sync_blocks_from_files(db: AsyncSession):
    """Crea/actualiza bloques según subdirectorios dentro de cada sector."""
    existing_sectors = {
        sector.name: sector for sector in (await db.execute(select(Sector))).scalars().all()
    }
    existing_blocks = {
        block.name: block for block in (await db.execute(select(Block))).scalars().all()
    }

    procesados = []
    for school_name in os.listdir(BASE_PATH):
        school_path = os.path.join(BASE_PATH, school_name)
        if not os.path.isdir(school_path):
            continue

        for sector_name in os.listdir(school_path):
            sector_path = os.path.join(school_path, sector_name)
            if not os.path.isdir(sector_path):
                continue

            sector = existing_sectors.get(sector_name)
            if not sector:
                continue

            for block_name in os.listdir(sector_path):
                block_path = os.path.join(sector_path, block_name)
                if not os.path.isdir(block_path):
                    continue

                tileset_path = os.path.join(block_path, "tileset.json")
                if os.path.exists(tileset_path):
                    lon, lat = get_center_from_tileset(tileset_path)
                else:
                    logger.warning(f"No se encontró tileset.json en {block_name}, asignando (0,0)")
                    lon, lat = 0.0, 0.0

                if block_name in existing_blocks:
                    block = existing_blocks[block_name]
                    block.point = WKTElement(f"POINT({lon} {lat})", srid=4326)
                    print(f"Bloque actualizado: {block_name}")
                else:
                    block = Block(
                        id=uuid4(), 
                        name=block_name, 
                        sector_id=sector.id,
                        point=WKTElement(f"POINT({lon} {lat})", srid=4326)
                        )
                    db.add(block)
                    print(f"Bloque agregado: {block_name}")

                procesados.append(block_name)

    await db.commit()
    return procesados

async def sync_problems_from_files(db: AsyncSession):
    """
    Recorre la estructura BASE_PATH/school/sector/block y, si existe un problems.json,
    crea problemas asociados al bloque correspondiente.
    """
    nuevos = []

    # Traer todos los bloques existentes con su sector y school
    existing_blocks = {
        block.id: block for block in (await db.execute(select(Block))).scalars().all()
    }

    for school_name in os.listdir(BASE_PATH):
        school_path = os.path.join(BASE_PATH, school_name)
        if not os.path.isdir(school_path):
            continue

        for sector_name in os.listdir(school_path):
            sector_path = os.path.join(school_path, sector_name)
            if not os.path.isdir(sector_path):
                continue

            for block_name in os.listdir(sector_path):
                block_path = os.path.join(sector_path, block_name)
                if not os.path.isdir(block_path):
                    continue

                # Obtener el bloque correspondiente
                block = next((b for b in existing_blocks.values() if b.name == block_name), None)
                if not block:
                    logger.warning(f"Bloque {block_name} no encontrado en DB, omitiendo problemas")
                    continue

                problems_path = os.path.join(block_path, "problems.json")
                if not os.path.exists(problems_path):
                    continue

                try:
                    with open(problems_path, "r", encoding="utf-8") as f:
                        problems_data = json.load(f)

                    bloque_nuevos = []
                    for item in problems_data:
                        name = item.get("nombre")
                        if not name:
                            continue
                        grade = item.get("grado")
                        sitstart = item.get("sitstart")
                        longitud = item.get("longitud")
                        altura = item.get("altura")
                        positions = item.get("positions")

                        # Evitar duplicados: comprobar si ya existe problema con mismo nombre y bloque
                        existing_problem = await db.execute(
                            select(Problem).where(Problem.name == name, Problem.block_id == block.id)
                        )
                        if existing_problem.scalars().first():
                            continue

                        problem = Problem(
                            id=uuid4(),
                            name=name,
                            block_id=block.id,
                            grade=grade,
                            sitstart=sitstart,
                            longitud=longitud,
                            altura=altura,
                            positions=positions
                        )
                        db.add(problem)
                        bloque_nuevos.append(name)

                    if bloque_nuevos:
                        nuevos.extend(bloque_nuevos)
                        print(f"Problemas añadidos para bloque {block_name}: {bloque_nuevos}")

                except Exception as e:
                    logger.error(f"Error leyendo problems.json en {block_name}: {e}")

    if nuevos:
        await db.commit()

    return nuevos

async def update(db: AsyncSession, buffer_meters: float = 5):
    """
    Actualiza escuelas, sectores, bloques y problemas según la estructura de directorios
    y calcula áreas de sectores y escuelas usando convex hull + buffer.
    """
    # --- Escuelas ---
    escuelas_creadas = await sync_schools_from_files(db)

    # --- Sectores ---
    sectores_creados = await sync_sectors_from_files(db)

    # --- Bloques ---
    bloques_creados_actualizados = await sync_blocks_from_files(db)

    # --- Problemas ---
    problemas_creados = await sync_problems_from_files(db)
    
    # Cargar sectores con sus bloques
    sectors_stmt = select(Sector).options(selectinload(Sector.blocks))
    sectors_result = await db.execute(sectors_stmt)
    sectors = sectors_result.scalars().all()
    
    for sector in sectors:
        points = []
        print(f"Procesando sector: {sector.name}")
        
        # Consultar coordenadas directamente con SQL
        coords_stmt = select(
            Block.name, 
            sa.func.ST_X(Block.point).label('lon'),
            sa.func.ST_Y(Block.point).label('lat')
        ).where(Block.sector_id == sector.id)
        
        coords_result = await db.execute(coords_stmt)
        blocks_coords = coords_result.all()
        
        for block_name, lon, lat in blocks_coords:
            if lon is not None and lat is not None:
                points.append(Point(lon, lat))
                print(f"  Bloque {block_name}: ({lon}, {lat})")
            else:
                print(f"  Bloque {block_name}: sin coordenadas")
        
        print(f"  Total puntos para sector {sector.name}: {len(points)}")
        
        if points:
            hull = calculate_convex_hull_area(points, buffer_meters=buffer_meters)
            if hull:
                sector.area = WKTElement(hull.wkt, srid=4326)
                print(f"  Área calculada para {sector.name}: {hull.wkt[:100]}...")
            else:
                print(f"  No se pudo calcular convex hull para {sector.name}")
        else:
            print(f"  Sector {sector.name} no tiene puntos válidos")

    await db.commit()

    # --- Calcular área de escuelas ---
    schools_stmt = select(School).options(selectinload(School.sectors))
    schools_result = await db.execute(schools_stmt)
    schools = schools_result.scalars().all()
    
    for school in schools:
        points = []
        for sector in school.sectors:
            if sector.area:
                try:
                    # Convertir Geometry a shapely Polygon
                    if hasattr(sector.area, '__class__') and hasattr(sector.area, 'desc'):
                        wkt_str = sector.area.desc
                    else:
                        wkt_str = str(sector.area)
                    
                    # Extraer coordenadas del polígono
                    polygon = wkt_loads(wkt_str)
                    
                    # Agregar todos los puntos del polígono
                    if hasattr(polygon, 'exterior'):
                        points.extend(list(polygon.exterior.coords))
                    elif hasattr(polygon, 'coords'):
                        points.extend(list(polygon.coords))
                    
                except Exception as e:
                    logger.error(f"Error procesando área del sector {sector.name}: {e}")
        
        if points:
            # Convertir coordenadas a Points
            point_objects = [Point(lon, lat) for lon, lat in points]
            hull = calculate_convex_hull_area(point_objects, buffer_meters=buffer_meters)
            
            if hull:
                school.area = WKTElement(hull.wkt, srid=4326)
                print(f"School {school.name} area actualizada: {hull.wkt[:100]}...")
            else:
                logger.warning(f"No se pudo calcular convex hull para school {school.name}")
        else:
            logger.warning(f"School {school.name} no tiene sectores con áreas calculadas")

    await db.commit()

    return {
        "schools_created_or_updated": escuelas_creadas,
        "sectors_created_or_updated": sectores_creados,
        "blocks_created_or_updated": bloques_creados_actualizados,
        "problems_created": problemas_creados
    }