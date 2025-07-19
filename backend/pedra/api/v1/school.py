from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from pedra.models.school import School
from database.utils import get_db

router = APIRouter(tags=["Schools"])

@router.get("")
async def list_schools(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(School))
    schools = result.scalars().all()
    return [
        {
            "id": int(s.id),
            "name": s.name,
            "geom": await db.scalar(s.polygon.ST_AsGeoJSON())
        }
        for s in schools
    ]

@router.get("/{school_id}")
async def get_school(school_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(School).where(School.id == school_id))
    school = result.scalar_one_or_none()
    if not school:
        raise HTTPException(status_code=404, detail="School not found")
    return {
        "id": int(school.id),
        "name": school.name,
        "geom": await db.scalar(school.polygon.ST_AsGeoJSON())
    }