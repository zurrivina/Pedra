"""Read and write block files under MODELS_DIR (files are the source of truth)."""
import json
import os
import tempfile
from pathlib import Path

from . import database


def block_file(model_path: str | None, name: str) -> Path:
    """Path of `name` inside a block dir; refuses paths outside MODELS_DIR."""
    if not model_path:
        raise ValueError("Block has no model_path")
    root = database.MODELS_DIR
    path = (root / model_path / name).resolve()
    if not path.is_relative_to(root):
        raise ValueError("Block path escapes MODELS_DIR")
    return path


def write_json_atomic(path: Path, data) -> None:
    """Write JSON via a temp file + os.replace, so readers never see half a file."""
    fd, tmp = tempfile.mkstemp(dir=path.parent, suffix=".tmp")
    try:
        with os.fdopen(fd, "w") as f:
            json.dump(data, f, indent=2, ensure_ascii=False)
            f.write("\n")
        os.replace(tmp, path)
    except BaseException:
        os.unlink(tmp)
        raise
