from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.models.block import Block
from app.database.connection import get_db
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
    """Obtener todos los bloques con sus rutas"""
    try:
        result = await db.execute(
            select(
                School.name.label('school_name'),
                Sector.name.label('sector_name'), 
                Block.name.label('block_name')
            )
            .join(Sector, Sector.school_id == School.id)
            .join(Block, Block.sector_id == Sector.id)
        )
        blocks = result.all()
        
        return [
            {
                "school": block.school_name,
                "sector": block.sector_name,
                "block": block.block_name,
                "url": f"/{slugify(block.school_name)}/{slugify(block.sector_name)}/{slugify(block.block_name)}"
            }
            for block in blocks
        ]
    except Exception as e:
        logger.error(f"Error obteniendo bloques: {e}")
        raise HTTPException(status_code=500, detail="Error interno del servidor")


@router.get("/block/{block_id}")
async def get_block(block_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Block).where(Block.id == block_id))
    block = result.scalar_one_or_none()
    if not block:
        raise HTTPException(status_code=404, detail="Block not found")

    return {
        "id": str(block.id),
        "name": block.name,
        "point": str(block.point) if block.point else None,
        "sector_id": str(block.sector_id) if block.sector_id else None,
        "sector_name": block.sector.name if block.sector else None,
        "problems": [
            {
                "id": str(p.id),
                "name": p.name,
                "grade": p.grade,
                "sitstart": p.sitstart,
                "longitud": p.longitud,
                "altura": p.altura
            }
            for p in block.problems
        ]
    }


@router.post("/blocks/sync")
async def sync_blocks(db: AsyncSession = Depends(get_db)):
    """Sincroniza la DB con los directorios de archivos"""
    nuevos = await sync_blocks_from_files(db)
    return {
        "message": "Sincronización completada",
        "nuevos_bloques": nuevos
    }