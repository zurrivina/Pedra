import json
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .. import crud, model_files, models, schemas
from ..database import get_db
from ..problems_reader import _normalize
from ..sync_service import ROUTE_FIELDS
from .auth import get_current_admin

router = APIRouter()


def _problems_path(block: models.Block):
    try:
        return model_files.block_file(block.model_path, "problems.json")
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


def _load_entries(path) -> list:
    if not path.exists():
        return []
    try:
        entries = json.loads(path.read_text())
    except (json.JSONDecodeError, OSError):
        raise HTTPException(status_code=400, detail="problems.json is unreadable")
    if not isinstance(entries, list):
        raise HTTPException(status_code=400, detail="problems.json is not a list")
    return entries


def _entry_name(entry):
    return (entry.get("name") or entry.get("nombre")) if isinstance(entry, dict) else None


def _find(entries: list, name: str) -> int | None:
    return next((i for i, e in enumerate(entries) if _entry_name(e) == name), None)


def _save(path, entries: list) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    model_files.write_json_atomic(path, entries)


@router.post("/blocks/{block_id}/routes", response_model=schemas.Route, status_code=201)
def create_route(
    block_id: UUID,
    route: schemas.RouteWrite,
    db: Session = Depends(get_db),
    _admin=Depends(get_current_admin),
):
    block = db.get(models.Block, block_id)
    if block is None:
        raise HTTPException(status_code=404, detail="Block not found")
    path = _problems_path(block)
    entries = _load_entries(path)
    if crud.get_route_by_name(db, route.name, block.id) or _find(entries, route.name) is not None:
        raise HTTPException(status_code=409, detail="Route already exists in this block")

    entry = route.model_dump()
    entries.append(entry)
    _save(path, entries)
    fields = _normalize(entry)
    db_route = crud.create_route(db, {
        "school_id": block.school_id, "school_name": block.school_name,
        "sector_id": block.sector_id, "sector_name": block.sector_name,
        "block_id": block.id, "block_name": block.name,
        "name": fields["name"],
        **{k: fields[k] for k in ROUTE_FIELDS},
    })
    db.commit()
    return db_route


@router.patch("/routes/{route_id}", response_model=schemas.Route)
def update_route(
    route_id: UUID,
    patch: schemas.RouteUpdate,
    db: Session = Depends(get_db),
    _admin=Depends(get_current_admin),
):
    route = db.get(models.Route, route_id)
    if route is None:
        raise HTTPException(status_code=404, detail="Route not found")
    block = db.get(models.Block, route.block_id)
    path = _problems_path(block)
    entries = _load_entries(path)

    changes = patch.model_dump(exclude_unset=True)
    new_name = changes.get("name")
    if new_name and new_name != route.name and crud.get_route_by_name(db, new_name, block.id):
        raise HTTPException(status_code=409, detail="Route already exists in this block")

    idx = _find(entries, route.name)
    if idx is None:
        # Entry vanished from the file: rebuild it from the DB row.
        entry = {k: getattr(route, k) for k in ("name", "grade", "grade_ss", "length", "height")}
        entries.append(entry)
    else:
        entry = entries[idx]
    if "lenght" in entry:  # legacy key: rewrite as `length`
        entry.setdefault("length", entry["lenght"])
        del entry["lenght"]
    entry.pop("nombre", None)
    entry.update(changes)
    entry.setdefault("name", route.name)
    _save(path, entries)

    fields = _normalize(entry)
    route.name = fields["name"]
    for k in ROUTE_FIELDS:
        setattr(route, k, fields[k])
    db.commit()
    return route


@router.delete("/routes/{route_id}", status_code=204)
def delete_route(
    route_id: UUID,
    db: Session = Depends(get_db),
    _admin=Depends(get_current_admin),
):
    route = db.get(models.Route, route_id)
    if route is None:
        raise HTTPException(status_code=404, detail="Route not found")
    path = _problems_path(db.get(models.Block, route.block_id))
    entries = _load_entries(path)
    idx = _find(entries, route.name)
    if idx is not None:
        del entries[idx]
        _save(path, entries)
    db.delete(route)
    db.commit()
