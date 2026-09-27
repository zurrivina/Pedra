import json
import logging
from pathlib import Path
from typing import List, Dict

logger = logging.getLogger(__name__)


def load_problems(file_path: str) -> List[Dict]:
    """Load and normalize a problems.json file.

    Normalizes field names across different school formats:
    - 'nombre' → 'name'
    - 'lenght' → 'length'
    Converts positions to WKT POINTZ/LINESTRINGZ geometry.
    """
    path = Path(file_path)
    if not path.exists():
        return []

    try:
        with open(path) as f:
            data = json.load(f)
    except (json.JSONDecodeError, OSError):
        logger.warning("Could not parse problems file %s; skipping it", path)
        return []

    if not isinstance(data, list):
        logger.warning("Problems file %s does not contain a list; skipping it", path)
        return []

    return [_normalize(item) for item in data if isinstance(item, dict)]


def _normalize(item: dict) -> dict:
    positions = item.get("positions", [])
    return {
        "name": item.get("name") or item.get("nombre", "Unknown"),
        "grade": item.get("grade"),
        "grade_ss": item.get("grade_ss"),
        "length": item.get("length") or item.get("lenght"),
        "height": item.get("height"),
        "positions": positions,
        "geometry": _positions_to_wkt(positions),
    }


def _positions_to_wkt(positions: list) -> str | None:
    """Convert positions to WKT POINTZ or LINESTRINGZ.

    Accepts both real-world formats: dicts ({"lat", "lon", "height"} — the
    actual problems.json shape) and [lat, lon, alt] lists.

    ponytail: naive conversion, no CRS validation — add when spatial queries matter.
    """
    if not positions:
        return None
    first = positions[0]
    if isinstance(first, dict):
        coords = [f"{p['lon']} {p['lat']} {p.get('height', 0)}" for p in positions]
    else:
        coords = [f"{lon} {lat} {alt}" for lat, lon, alt in positions]
    if len(coords) == 1:
        return f"POINTZ({coords[0]})"
    return f"LINESTRINGZ({', '.join(coords)})"
