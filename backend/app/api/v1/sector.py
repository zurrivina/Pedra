from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.models.sector import Sector
from app.database.connection import get_db

router = APIRouter(tags=["Sectors"])

@router.get("/sectors")
async def list_sectors(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Sector))
    sectors = result.scalars().all()
    return [
        {
            "id": str(s.id),
            "name": s.name,
            "school_id": str(s.school_id),
            "school_name": s.school.name if s.school else None,
            "area": str(s.area) if s.area else None,
            "blocks": [{"id": str(b.id), "name": b.name} for b in s.blocks]
        }
        for s in sectors
    ]


@router.get("/sector/{sector_id}")
async def get_sector(sector_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Sector).where(Sector.id == sector_id))
    sector = result.scalar_one_or_none()
    if not sector:
        raise HTTPException(status_code=404, detail="Sector not found")

    return {
        "id": str(sector.id),
        "name": sector.name,
        "school_id": str(sector.school_id),
        "school_name": sector.school.name if sector.school else None,
        "area": str(sector.area) if sector.area else None,
        "blocks": [
            {
                "id": str(b.id),
                "name": b.name,
                "point": str(b.point) if b.point else None
            }
            for b in sector.blocks
        ]
    }
