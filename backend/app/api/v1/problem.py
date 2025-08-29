from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.models.problem import Problem
from app.database.connection import get_db

router = APIRouter(tags=["Problems"])

@router.get("/problems")
async def list_problems(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Problem))
    problems = result.scalars().all()
    return [
        {
            "id": str(p.id),
            "name": p.name,
            "grade": p.grade,
            "sitstart": p.sitstart,
            "longitud": p.longitud,
            "altura": p.altura,
            "block_id": str(p.block_id),
            "block_name": str(p.block_name)
        }
        for p in problems
    ]

@router.get("/problem/{problem_id}")
async def get_problem(problem_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Problem).where(Problem.id == problem_id))
    problem = result.scalar_one_or_none()
    if not problem:
        raise HTTPException(status_code=404, detail="Problem not found")
    return {
        "id": str(problem.id),
        "name": problem.name,
        "grade": problem.grade,
        "sitstart": problem.sitstart,
        "longitud": problem.longitud,
        "altura": problem.altura,
        "block_id": str(problem.block_id),
        "block_name": str(problem.block_name)
    }