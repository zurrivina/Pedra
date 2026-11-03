"""Bake a block transform into its .glb files (the file itself carries the placement).

Only the JSON chunk changes: one root node named `pedra_transform` gets the matrix and the
scene's old roots as children, so meshopt/Draco buffers are copied byte for byte. Saving again
replaces that node's matrix (idempotent); the identity undoes the bake.
"""
import json
import math
import os
import struct
import tempfile
from pathlib import Path

WRAPPER = "pedra_transform"
# Must match ALT_OFFSET in frontend/src/map/modelLayer.ts: the frontend lifts the glTF scene
# by this much *inside* the transform, so the baked matrix is conjugated by it.
ALT_OFFSET = 0.5

Mat = list[list[float]]


def _mul(a: Mat, b: Mat) -> Mat:
    return [[sum(a[i][k] * b[k][j] for k in range(4)) for j in range(4)] for i in range(4)]


def _translation(x: float, y: float, z: float) -> Mat:
    return [[1, 0, 0, x], [0, 1, 0, y], [0, 0, 1, z], [0, 0, 0, 1]]


def transform_matrix(t: dict) -> Mat:
    """Same pose as transformToMatrix() in modelLayer.ts: T(e, u, -n) · Rx·Ry·Rz · S."""
    e, u, n = t["translate"]
    rx, ry, rz = (math.radians(a) for a in t["rotate"])
    s = t["scale"]
    cx, sx, cy, sy, cz, sz = math.cos(rx), math.sin(rx), math.cos(ry), math.sin(ry), math.cos(rz), math.sin(rz)
    rot_x = [[1, 0, 0, 0], [0, cx, -sx, 0], [0, sx, cx, 0], [0, 0, 0, 1]]
    rot_y = [[cy, 0, sy, 0], [0, 1, 0, 0], [-sy, 0, cy, 0], [0, 0, 0, 1]]
    rot_z = [[cz, -sz, 0, 0], [sz, cz, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]]
    scale = [[s, 0, 0, 0], [0, s, 0, 0], [0, 0, s, 0], [0, 0, 0, 1]]
    return _mul(_translation(e, u, -n), _mul(_mul(rot_x, _mul(rot_y, rot_z)), scale))


def baked_matrix(t: dict | None) -> list[float]:
    """Column-major glTF matrix of T(-ALT)·M·T(ALT), so the frontend's lift stays outside."""
    if t is None:
        m = _translation(0, 0, 0)
    else:
        m = _mul(_translation(0, -ALT_OFFSET, 0), _mul(transform_matrix(t), _translation(0, ALT_OFFSET, 0)))
    return [m[i][j] for j in range(4) for i in range(4)]


def set_root_matrix(path: Path, matrix: list[float]) -> None:
    """Put `matrix` on the file's `pedra_transform` root node (created on first use)."""
    data = path.read_bytes()
    if len(data) < 20:
        raise ValueError(f"{path.name} is not a glTF 2.0 binary")
    magic, version, _ = struct.unpack_from("<4sII", data)
    json_len, json_type = struct.unpack_from("<I4s", data, 12)
    if magic != b"glTF" or version != 2 or json_type != b"JSON":
        raise ValueError(f"{path.name} is not a glTF 2.0 binary")
    gltf = json.loads(data[20:20 + json_len])
    rest = data[20 + json_len:]  # BIN chunk (and any other chunk), untouched

    nodes = gltf.setdefault("nodes", [])
    try:
        scene = gltf["scenes"][gltf.get("scene", 0)]
    except (KeyError, IndexError):
        raise ValueError(f"{path.name} has no scene")
    roots = scene.get("nodes", [])
    wrapper = next((i for i in roots if nodes[i].get("name") == WRAPPER), None)
    if wrapper is None:
        nodes.append({"name": WRAPPER, "children": roots})
        wrapper = len(nodes) - 1
        scene["nodes"] = [wrapper]
    for key in ("translation", "rotation", "scale"):  # gltf-transform rewrites matrix as TRS
        nodes[wrapper].pop(key, None)
    nodes[wrapper]["matrix"] = matrix

    chunk = json.dumps(gltf, separators=(",", ":")).encode()
    chunk += b" " * (-len(chunk) % 4)  # JSON chunk is space-padded to 4 bytes
    out = (struct.pack("<4sII", b"glTF", 2, 20 + len(chunk) + len(rest))
           + struct.pack("<I4s", len(chunk), b"JSON") + chunk + rest)
    fd, tmp = tempfile.mkstemp(dir=path.parent, suffix=".tmp")
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(out)
        os.chmod(tmp, path.stat().st_mode & 0o777)  # mkstemp is 0600; keep the model readable
        os.replace(tmp, path)
    except BaseException:
        os.unlink(tmp)
        raise


def block_glbs(block_dir: Path) -> list[Path]:
    """The files GET /blocks/{id}/model can serve: every top-level .glb, else the root tile."""
    glbs = sorted(block_dir.glob("*.glb"))
    root_tile = block_dir / "tiles" / "0" / "0" / "0" / "0.glb"
    return glbs or ([root_tile] if root_tile.is_file() else [])
