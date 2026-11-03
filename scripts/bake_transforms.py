"""Bake every block's metadata.json transform into its .glb files (backend/app/glb.py).

One-off migration for transforms saved before PUT /blocks/{id}/transform baked them.
Idempotent: it only sets the `pedra_transform` node's matrix, so re-running is harmless.
Usage: cd backend && poetry run python ../scripts/bake_transforms.py
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from app import glb  # noqa: E402
from app.database import MODELS_DIR  # noqa: E402

for meta in sorted(MODELS_DIR.glob("*/*/*/metadata.json")):
    t = json.loads(meta.read_text()).get("transform")
    if t is None:
        continue
    for model in glb.block_glbs(meta.parent):
        glb.set_root_matrix(model, glb.baked_matrix(t))
        print(f"baked {model.relative_to(MODELS_DIR)}")
