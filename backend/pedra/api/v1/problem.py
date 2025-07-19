from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from pedra.models.problem import Problem
from database.utils import get_db

router = APIRouter(tags=["Problems"])

@router.get("")
async def list_problems(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Problem))
    problems = result.scalars().all()
    return [
        {
            "id": int(p.id),
            "name": p.name,
            "geom": await db.scalar(p.point.ST_AsGeoJSON()),
            "block_id": int(p.block_id),
            "sector_id": int(p.sector_id),
            "school_id": int(p.school_id)
        }
        for p in problems
    ]

@router.get("/{problem_id}")
async def get_problem(problem_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Problem).where(Problem.id == problem_id))
    problem = result.scalar_one_or_none()
    if not problem:
        raise HTTPException(status_code=404, detail="Problem not found")
    return {
        "id": int(problem.id),
        "name": problem.name,
        "geom": await db.scalar(problem.point.ST_AsGeoJSON()),
        "block_id": int(problem.block_id),
        "sector_id": int(problem.sector_id),
        "school_id": int(problem.school_id)
    }