import os
import time
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pedra.database.connection import engine, AsyncSessionLocal, Base
import pedra.api.v1 as api_pedra
from pedra.settings.config import settings

app = FastAPI(
    title=settings.app_name,
    version="1.0.0"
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
    # Crear tablas si no existen
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

@app.on_event("shutdown")
async def shutdown():
    await engine.dispose()

# Registrar routers
router_prefix = "/api/v1"
app.include_router(api_pedra.school_router, prefix=router_prefix, tags=["Schools"])
app.include_router(api_pedra.sector_router, prefix=router_prefix, tags=["Sectors"])
app.include_router(api_pedra.block_router, prefix=router_prefix, tags=["Blocks"])
app.include_router(api_pedra.problem_router, prefix=router_prefix, tags=["Problems"])
app.include_router(api_pedra.editor_router, prefix=router_prefix, tags=["Editors"])

@app.get("/")
async def root():
    return {"message": "API en funcionamiento"}

@app.get("/healthcheck")
async def healthcheck():
    return {"status": "ok"}