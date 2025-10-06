from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from sqlalchemy.orm.attributes import flag_modified

import uuid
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
            "length": p.length,
            "height": p.height,
            "block_id": str(p.block_id),
            "block_name": p.block_name,
            "sector_id": str(p.sector_id),
            "sector_name": p.sector_name,
            "school_id": str(p.school_id),
            "school_name": p.school_name
        }
        for p in problems
    ]

@router.get("/problem/{problem_id}")
async def get_problem(problem_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Problem).where(Problem.id == problem_id))
    p = result.scalar_one_or_none()
    if not p:
        raise HTTPException(status_code=404, detail="Problem not found")
    return {
            "id": str(p.id),
            "name": p.name,
            "grade": p.grade,
            "sitstart": p.sitstart,
            "length": p.length,
            "height": p.height,
            "block_id": str(p.block_id),
            "block_name": p.block_name,
            "sector_id": str(p.sector_id),
            "sector_name": p.sector_name,
            "school_id": str(p.school_id),
            "school_name": p.school_name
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
            "name": p.name,
            "grade": p.grade,
            "sitstart": p.sitstart,
            "length": p.length,
            "height": p.height,
            "block_id": str(p.block_id),
            "block_name": p.block_name,
            "sector_id": str(p.sector_id),
            "sector_name": p.sector_name,
            "school_id": str(p.school_id),
            "school_name": p.school_name
        }
        for p in block_obj.problems
    ]

    return problems

@router.post("/{school}/{sector}/{block}/new-problem", status_code=201)
async def create_problem(
    school: str,
    sector: str,
    block: str,
    problem_data: dict,
    db: AsyncSession = Depends(get_db)
):
    """
    Crea un nuevo problema en un bloque específico de una escuela y sector.
    problem_data debe tener:
    {
        "nombre": "Nombre del problema",
        "grado": "6b+",
        "sitstart": true,
        "longitud": 4.2,
        "altura": 3.5,
        "positions": [{"lon": -8.123, "lat": 42.123, "height": 3.5}, ...]
    }
    """

    if not problem_data.get("nombre"):
        raise HTTPException(status_code=400, detail="nombre es obligatorio")

    result = await db.execute(select(School).where(School.name == school))
    school_obj = result.scalars().first()
    if not school_obj:
        raise HTTPException(status_code=404, detail=f"Escuela '{school}' no encontrada")

    result = await db.execute(
        select(Sector).where(Sector.name == sector, Sector.school_id == school_obj.id)
    )
    sector_obj = result.scalars().first()
    if not sector_obj:
        raise HTTPException(status_code=404, detail=f"Sector '{sector}' no encontrado en la escuela '{school}'")

    result = await db.execute(
        select(Block).where(Block.name == block, Block.sector_id == sector_obj.id)
    )
    block_obj = result.scalars().first()
    if not block_obj:
        raise HTTPException(status_code=404, detail=f"Bloque '{block}' no encontrado en el sector '{sector}'")

    result = await db.execute(
        select(Problem).where(
            Problem.name == problem_data["nombre"],
            Problem.block_id == block_obj.id
        )
    )
    if result.scalars().first():
        raise HTTPException(status_code=400, detail="Ya existe un problema con ese nombre en este bloque")

    problem = Problem(
        id=uuid.uuid4(),
        name=problem_data.get("nombre"),
        grade=problem_data.get("grado"),
        sitstart=problem_data.get("sitstart"),
        length=problem_data.get("longitud"),
        height=problem_data.get("altura"),
        positions=problem_data.get("positions"),
        block_id=block_obj.id,
        block_name=block_obj.name,
        sector_id=sector_obj.id,
        sector_name=sector_obj.name,
        school_id=school_obj.id,
        school_name=school_obj.name
    )

    db.add(problem)
    await db.commit()
    await db.refresh(problem)

    return {
        "id": str(problem.id),
        "nombre": problem.name,
        "grado": problem.grade,
        "sitstart": problem.sitstart,
        "longitud": problem.length,
        "altura": problem.height,
        "positions": problem.positions,
        "block_id": block_obj.id,
        "block_name": block_obj.name,
        "sector_id": sector_obj.id,
        "sector_name": sector_obj.name,
        "school_id": school_obj.id,
        "school_name": school_obj.name,
    }

@router.delete("/problem/{problem_id}", status_code=200)
async def delete_problem(problem_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Problem).where(Problem.id == problem_id))
    problem = result.scalars().first()

    if not problem:
        raise HTTPException(status_code=404, detail="Problem not found")

    await db.delete(problem)
    await db.commit()

@router.put("/problem/{problem_id}", status_code=200)
async def update_problem(problem_id: str, problem_data: dict, db: AsyncSession = Depends(get_db)):
    """
    Actualiza un problema existente. 
    problem_data puede contener:
    {
        "nombre": "Nuevo nombre",
        "grado": "6c",
        "sitstart": true,
        "longitud": 4.5,
        "altura": 4.0,
        "positions": [{"lon": -8.123, "lat": 42.123, "height": 3.5}, ...]
    }
    """
    result = await db.execute(select(Problem).where(Problem.id == problem_id))
    p = result.scalars().first()

    if not p:
        raise HTTPException(status_code=404, detail="Problem not found")

    if "nombre" in problem_data:
        p.name = problem_data["nombre"]
    if "grado" in problem_data:
        p.grade = problem_data["grado"]
    if "sitstart" in problem_data:
        p.sitstart = problem_data["sitstart"]
    if "longitud" in problem_data:
        p.length = problem_data["longitud"]
    if "altura" in problem_data:
        p.height = problem_data["altura"]
    if "positions" in problem_data:
        p.positions = problem_data["positions"]
        flag_modified(p, "positions")

    db.add(p)
    await db.commit()
    await db.refresh(p)

    return {
        "id": str(p.id),
        "nombre": p.name,
        "grado": p.grade,
        "sitstart": p.sitstart,
        "longitud": p.length,
        "altura": p.height,
        "positions": p.positions,
    }
