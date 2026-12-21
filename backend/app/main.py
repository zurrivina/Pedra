import logging
import os
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from sqlalchemy.orm import Session

from . import models
from .api import auth, blocks, routes, schools, sectors, sync
from .database import MODELS_DIR, engine, get_db


@asynccontextmanager
async def lifespan(_: FastAPI):
    # ponytail: create_all instead of migrations. Catalog data is rebuildable
    # from 3dmodels/ via POST /sync/import, but users are NOT: never delete the
    # DB to change a column. create_all skips existing tables, so new columns
    # on them need an explicit idempotent ALTER below.
    models.Base.metadata.create_all(bind=engine)
    with engine.begin() as conn:
        conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin BOOLEAN DEFAULT FALSE"))
    yield


app = FastAPI(title="Pedra Backend", version="0.1.0", lifespan=lifespan)


@app.exception_handler(RequestValidationError)
async def _validation_error(request: Request, exc: RequestValidationError):
    # Default handler echoes the rejected input; a NaN/inf there is not JSON-encodable (500).
    errors = [{"type": e["type"], "loc": e["loc"], "msg": e["msg"]} for e in exc.errors()]
    return JSONResponse(status_code=422, content={"detail": errors})

if MODELS_DIR.is_dir():
    app.mount("/static/3dmodels", StaticFiles(directory=str(MODELS_DIR)), name="3dmodels")
else:
    logging.getLogger(__name__).warning("MODELS_DIR %s is not a directory; /static/3dmodels is disabled", MODELS_DIR)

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
app.include_router(routes.router, prefix="/api/v1", tags=["routes"])
app.include_router(sync.router, prefix="/api/v1", tags=["sync"])


@app.get("/")
async def root():
    return {"message": "Welcome to Pedra Backend"}


@app.get("/api/v1/health")
def health(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        logging.getLogger(__name__).exception("Health check: DB unreachable")
        return JSONResponse(status_code=503, content={"status": "db_unavailable"})
    return {"status": "ok"}
