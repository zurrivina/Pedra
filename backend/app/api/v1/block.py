from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from geoalchemy2 import functions as geofunc
from app.models.block import Block
from app.database.connection import get_db
from app.services.utils import wkt_to_geojson
from fastapi import FastAPI, Depends, HTTPException
from app.services.utils import slugify
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.models.school import School
from app.models.sector import Sector
from app.models.block import Block

import logging

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger(__name__)

router = APIRouter(tags=["Blocks"])

@router.get("/blocks")
async def get_blocks(db: AsyncSession = Depends(get_db)):
    try:
        result = await db.execute(
            select(Block).options(selectinload(Block.problems))
        )
        blocks = result.scalars().all()

        data = []
        for b in blocks:

            data.append({
                "id": str(b.id),
                "name": b.name,
                "block_id": str(b.sector_id),
                "problems": [{"id": str(problem.id), "name": problem.name, "grade": problem.grade} for problem in b.problems]
            })

        return data
    except Exception as e:
        logger.error(f"Error obteniendo bloques: {e}")
        raise HTTPException(status_code=500, detail="Error interno del servidor")

@router.get("/{sector_id}/blocks/geojson")
async def get_blocks_geojson(sector_id: str, db: AsyncSession = Depends(get_db)):
    try:
        sector_result = await db.execute(select(Sector).where(Sector.id == sector_id))
        sector = sector_result.scalar_one_or_none()
        if not sector:
            raise HTTPException(status_code=404, detail="Sector not found for this school")
        result = await db.execute(
            select(
                Block.id,
                Block.name,
                Block.sector_id,
                geofunc.ST_AsText(Block.point).label("point")
            ).where(Block.sector_id == sector.id)
        )
        rows = result.all()

        features = []
        for row in rows:
            try:
                geometry = wkt_to_geojson(row[3])
            except:
                geometry = None

            features.append({
                "type": "Feature",
                "geometry": geometry,
                "properties": {
                    "id": str(row.id),
                    "name": row.name,
                    "sector_id": str(row.sector_id),
                }
            })

        return {
            "type": "FeatureCollection",
            "features": features
        }


    except Exception as e:
        logger.error(f"Error obteniendo bloques para {sector_id}: {e}")
        import traceback
        logger.error(traceback.format_exc())
        raise HTTPException(status_code=500, detail="Error interno del servidor")
