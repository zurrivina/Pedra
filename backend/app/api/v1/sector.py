from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from geoalchemy2 import functions as geofunc
import traceback
from app.models.sector import Sector
from app.database.connection import get_db
from app.services.utils import wkt_to_geojson
import logging

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger(__name__)


router = APIRouter(tags=["Sectors"])


@router.get("/sectors")
async def list_schools(db: AsyncSession = Depends(get_db)):
    try:
        result = await db.execute(
            select(Sector).options(selectinload(Sector.blocks))
        )
        sectors = result.scalars().all()

        data = []
        for s in sectors:

            data.append({
                "id": str(s.id),
                "name": s.name,
                "school_id": str(s.school_id),
                "school_name": s.school_name,
                "blocks": [{"id": str(b.id), "name": b.name} for b in s.blocks],
                "problems": [{"id": str(p.id), "name": p.name, "grade": p.grade} for p in s.problems]
            })

        return data

    except Exception as e:
        logger.error(f"Error obteniendo sectores: {e}")
        logger.error(traceback.format_exc())
        raise HTTPException(status_code=500, detail="Error interno del servidor")
    
@router.get("/{school_id}/sectors")
async def get_sectors_geojson(school_id: str, db: AsyncSession = Depends(get_db)):
    try:
        result = await db.execute(
            select(
                Sector.id,
                Sector.name,
                geofunc.ST_AsText(Sector.area).label("area"),
                Sector.school_id,
                Sector.school_name,
                Sector.blocks,
                Sector.problems
            ).where(Sector.school_id == school_id)
        )
        rows = result.all()

        features = []
        for row in rows:
            try:
                geometry = wkt_to_geojson(row.area)
            except:
                geometry = None

            features.append({
                "type": "Feature",
                "geometry": geometry,
                "properties": {
                    "id": str(row.id),
                    "name": row.name,
                    "school_id": str(row.school_id),
                    "school_name": str(row.school_name),
                    "blocks": [{"id": str(b.id), "name": b.name} for b in row.blocks],
                    "problems": [{"id": str(p.id), "name": p.name, "grade": p.grade} for p in row.problems]
            
                }
            })

        return {
            "type": "FeatureCollection",
            "features": features
        }

    except Exception as e:
        logger.error(f"Error obteniendo sectores para la escuela {school_id}: {e}")
        logger.error(traceback.format_exc())
        raise HTTPException(status_code=500, detail="Error interno del servidor")