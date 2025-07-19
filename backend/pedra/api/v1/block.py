from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from pedra.models.block import Block
from database.utils import get_db

router = APIRouter(tags=["Blocks"])

@router.get("")
async def list_blocks(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Block))
    blocks = result.scalars().all()
    return [
        {
            "id": int(b.id),
            "name": b.name,
            "geom": await db.scalar(b.point.ST_AsGeoJSON()),
            "sector_id": int(b.sector_id),
            "school_id": int(b.school_id),
            "mesh_file": b.mesh_file
        }
        for b in blocks
    ]

@router.get("/{block_id}")
async def get_block(block_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Block).where(Block.id == block_id))
    block = result.scalar_one_or_none()
    if not block:
        raise HTTPException(status_code=404, detail="Block not found")
    return {
        "id": int(block.id),
        "name": block.name,
        "geom": await db.scalar(block.point.ST_AsGeoJSON()),
        "sector_id": int(block.sector_id),
        "school_id": int(block.school_id),
        "mesh_file": block.mesh_file
    }