from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from .database import engine
from . import models
from .api import schools, sectors, blocks, auth, sync

models.Base.metadata.create_all(bind=engine)

app = FastAPI(title="Pedra Backend", version="0.1.0")

_3dmodels_path = Path(__file__).resolve().parents[2] / "3dmodels"
if _3dmodels_path.is_dir():
    app.mount("/static/3dmodels", StaticFiles(directory=str(_3dmodels_path)), name="3dmodels")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:5174", "http://127.0.0.1:5174"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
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