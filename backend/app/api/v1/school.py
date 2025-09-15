from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from geoalchemy2 import functions as geofunc
import traceback
from app.models.school import School
from app.database.connection import get_db
from app.services.utils import wkt_to_geojson
import logging

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger(__name__)

router = APIRouter(tags=["Schools"])


@router.get("/schools")
async def list_schools(db: AsyncSession = Depends(get_db)):
    try:
        result = await db.execute(
            select(School).options(selectinload(School.sectors))
        )
        schools = result.scalars().all()

        data = []
        for s in schools:

            data.append({
                "id": str(s.id),
                "name": s.name,
                "sectors": [{"id": str(sec.id), "name": sec.name} for sec in s.sectors]
            })

        return data

    except Exception as e:
        logger.error(f"Error obteniendo escuelas: {e}")
        logger.error(traceback.format_exc())
        raise HTTPException(status_code=500, detail="Error interno del servidor")
    
@router.get("/schools/geojson")
async def get_schools_geojson(db: AsyncSession = Depends(get_db)):
    try:
        result = await db.execute(
            select(
                School.id,
                School.name,
                geofunc.ST_AsText(School.area).label("area")
            )
        )
        rows = result.all()

        features = []
        for row in rows:
            if not row.area:
                continue

            try:
                geometry = wkt_to_geojson(row.area)
                if not geometry:
                    logger.warning(f"Escuela {row.id} tiene geometría vacía")
                    continue
            except Exception as e:
                logger.error(f"Error parsing WKT for school {row.id}: {e}")
                continue

            features.append({
                "type": "Feature",
                "geometry": geometry,
                "properties": {
                    "id": str(row.id),
                    "name": row.name,
                }
            })

        return {
            "type": "FeatureCollection",
            "features": features
        }

    except Exception as e:
        logger.error(f"Error obteniendo escuelas: {e}")
        raise HTTPException(status_code=500, detail="Error interno del servidor")
    