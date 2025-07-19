from pedra.api.v1.block import router as block_router
from pedra.api.v1.school import router as school_router
from pedra.api.v1.sector import router as sector_router
from pedra.api.v1.problem import router as problem_router
from pedra.api.v1.editor import router as editor_router

__all__ = [
    "block_router", 
    "school_router", 
    "sector_router", 
    "problem_router",
    "editor_router",
    ]