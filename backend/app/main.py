import os
import time
from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware
from app.database.connection import engine, AsyncSessionLocal, Base
import app.api.v1 as api_pedra
from app.settings.config import settings
import logging
from app.database.connection import get_db
from app.services.sync import update
from sqlalchemy.ext.asyncio import AsyncSession

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger(__name__)

app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    root_path="/api" 
)

# Configuración de CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
async def startup():
    logger.info("Aplicación iniciando...")
    # Crear tablas si no existen
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    logger.info("Tablas creadas o ya existentes")

@app.on_event("shutdown")
async def shutdown():
    logger.info("Aplicación cerrándose...")
    await engine.dispose()

router_prefix = "/v1"
app.include_router(api_pedra.school_router, prefix=router_prefix, tags=["Schools"])
app.include_router(api_pedra.sector_router, prefix=router_prefix, tags=["Sectors"])
app.include_router(api_pedra.block_router, prefix=router_prefix, tags=["Blocks"])
app.include_router(api_pedra.problem_router, prefix=router_prefix, tags=["Problems"])

@app.get("/")
async def root():
    return {"message": "API en funcionamiento"}

@app.get("/healthcheck")
async def healthcheck():
    return {"status": "ok"}

@app.post("/update")
async def api_update_all(db: AsyncSession = Depends(get_db)):
    """
    Actualiza todos los bloques y problemas leyendo los directorios de 3DTiles.
    """
    return await update(db)