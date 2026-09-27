import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from . import models
from .api import auth, blocks, schools, sectors, sync
from .database import engine


@asynccontextmanager
async def lifespan(_: FastAPI):
    # ponytail: create_all instead of migrations — the DB is derived data,
    # fully rebuildable from 3dmodels/ via POST /sync/import. Column changes
    # on an existing database still require deleting databases/main.duckdb.
    models.Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(title="Pedra Backend", version="0.1.0", lifespan=lifespan)

_3dmodels_path = Path(__file__).resolve().parents[2] / "3dmodels"
if _3dmodels_path.is_dir():
    app.mount("/static/3dmodels", StaticFiles(directory=str(_3dmodels_path)), name="3dmodels")

_origins = os.getenv(
    "CORS_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in _origins.split(",") if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api/v1/auth", tags=["auth"])
app.include_router(schools.router, prefix="/api/v1", tags=["schools"])
app.include_router(sectors.router, prefix="/api/v1", tags=["sectors"])
app.include_router(blocks.router, prefix="/api/v1", tags=["blocks"])
app.include_router(sync.router, prefix="/api/v1", tags=["sync"])


@app.get("/")
async def root():
    return {"message": "Welcome to Pedra Backend"}


@app.get("/api/v1/health")
async def health():
    return {"status": "ok"}
