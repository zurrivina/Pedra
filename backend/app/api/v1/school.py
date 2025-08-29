from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.models.school import School
from app.database.connection import get_db

router = APIRouter(tags=["Schools"])

@router.get("/schools")
async def list_schools(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(School))
    schools = result.scalars().all()
    return [
        {
            "id": str(s.id),
            "name": s.name,
            "area": str(s.area) if s.area else None,
            "sectors": [
                {"id": str(sec.id), "name": sec.name} for sec in s.sectors
            ]
        }
        for s in schools
    ]


@router.get("/school/{school_id}")
async def get_school(school_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(School).where(School.id == school_id))
    school = result.scalar_one_or_none()
    if not school:
        raise HTTPException(status_code=404, detail="School not found")

    return {
        "id": str(school.id),
        "name": school.name,
        "area": str(school.area) if school.area else None,
        "sectors": [
            {
                "id": str(sec.id),
                "name": sec.name,
                "blocks": [
                    {"id": str(b.id), "name": b.name} for b in sec.blocks
                ]
            }
            for sec in school.sectors
        ]
    }
