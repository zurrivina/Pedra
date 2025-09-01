from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from app.models.problem import Problem
from app.models.block import Block
from app.models.sector import Sector
from app.models.school import School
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
            "block_id": str(p.block_id)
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
        "block_id": str(problem.block_id)
    }

@router.get("/{school}/{sector}/{block}/problems")
async def get_problems(school: str, sector: str, block: str, db: AsyncSession = Depends(get_db)):
    # Precargar problemas
    result = await db.execute(
        select(Block)
        .options(selectinload(Block.problems))
        .join(Block.sector)
        .join(Sector.school)
        .where(School.name == school)
        .where(Sector.name == sector)
        .where(Block.name == block)
    )
    block_obj = result.scalars().first()

    if not block_obj:
        raise HTTPException(status_code=404, detail="Block not found")

    problems = [
        {
            "id": str(p.id),
            "nombre": p.name,
            "grado": p.grade,
            "sitstart": p.sitstart,
            "longitud": p.longitud,
            "altura": p.altura,
            "positions": p.positions,
        }
        for p in block_obj.problems
    ]

    return problems