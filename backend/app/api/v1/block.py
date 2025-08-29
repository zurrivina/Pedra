from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from app.models.block import Block
from app.database.connection import get_db
from app.services.sync import sync_blocks_from_files, sync_problems_from_files
import httpx
from uuid import UUID

router = APIRouter(tags=["Blocks"])


@router.get("/blocks")
async def list_blocks(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Block))
    blocks = result.scalars().all()
    return blocks


@router.post("/blocks/sync")
async def sync_blocks(db: AsyncSession = Depends(get_db)):
    """Sincroniza la DB con los directorios de archivos"""
    nuevos = await sync_blocks_from_files(db)
    return {
        "message": "Sincronización completada",
        "nuevos_bloques": nuevos
    }


@router.get("/block/{block_name}")
async def get_block(block_name: str, db: AsyncSession = Depends(get_db)):
    """Obtiene un bloque por nombre"""
    result = await db.execute(select(Block).where(Block.name == block_name))
    block = result.scalar_one_or_none()
    if not block:
        raise HTTPException(status_code=404, detail="Block not found")

    return {
        "id": str(block.id),
        "name": block.name,
        "geom": await db.scalar(block.point.ST_AsGeoJSON()),
    }


@router.post("/block/{block_name}/update-problems")
async def update_problems(block_name: str, db: AsyncSession = Depends(get_db)):
    """
    Actualiza los problemas asociados a un bloque específico leyendo su problems.json
    """
    # Buscar el bloque por nombre
    result = await db.execute(select(Block).where(Block.name == block_name))
    block = result.scalar_one_or_none()
    if not block:
        raise HTTPException(status_code=404, detail="Block not found")

    # Crear un dict con un solo bloque, que es lo que espera sync_problems_from_files
    existing_blocks = {block_name: block}

    # Llamar a la función de sincronización
    nuevos_problems = await sync_problems_from_files(db, existing_blocks)

    return {
        "message": f"Problemas del bloque '{block_name}' actualizados",
        "nuevos_problems": nuevos_problems
    }