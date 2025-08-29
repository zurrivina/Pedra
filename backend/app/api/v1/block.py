from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.models.block import Block
from app.database.connection import get_db

router = APIRouter(tags=["Blocks"])

@router.get("/blocks")
async def list_blocks(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Block))
    blocks = result.scalars().all()
    return [
        {
            "id": str(b.id),
            "name": b.name,
            "point": str(b.point) if b.point else None,
            "sector_id": str(b.sector_id) if b.sector_id else None,
            "sector_name": b.sector.name if b.sector else None,
            "problems": [
                {
                    "id": str(p.id),
                    "name": p.name,
                    "grade": p.grade,
                    "sitstart": p.sitstart,
                    "longitud": p.longitud,
                    "altura": p.altura
                }
                for p in b.problems
            ]
        }
        for b in blocks
    ]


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