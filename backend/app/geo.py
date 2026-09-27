import json
import logging
import math
from pathlib import Path
from typing import Optional, Tuple

logger = logging.getLogger(__name__)

# WGS84 ellipsoid
_WGS84_A = 6378137.0
_WGS84_F = 1 / 298.257223563


def ecef_to_wgs84(x: float, y: float, z: float) -> Tuple[float, float]:
    """Convert ECEF meters to (lat, lng) degrees.

    Fixed-point iteration; 5 passes converge well below a millimeter.
    """
    e2 = _WGS84_F * (2 - _WGS84_F)
    lng = math.atan2(y, x)
    p = math.hypot(x, y)
    lat = math.atan2(z, p * (1 - e2))
    for _ in range(5):
        n = _WGS84_A / math.sqrt(1 - e2 * math.sin(lat) ** 2)
        lat = math.atan2(z + e2 * n * math.sin(lat), p)
    return math.degrees(lat), math.degrees(lng)


def block_geo(block_path: Path) -> Tuple[Optional[float], Optional[float]]:
    """Return (lat, lng) for a block, derived from its model.

    Strategy (agreed C with fallback A):
      - metadata.json: if it carries `centroid_lat`/`centroid_lng` (GPS anchor),
        use them directly (fallback A).
      - otherwise the tileset.json root transform, which georeferences the
        model in ECEF (WebODM/Cesium 3D Tiles default). Verified against the
        real GPS tracks in problems.json (~2 m agreement).
    Returns (None, None) when no location can be determined.
    """
    meta = block_path / "metadata.json"
    if meta.exists():
        try:
            data = json.loads(meta.read_text())
        except (json.JSONDecodeError, OSError):
            logger.warning(
                "Could not parse %s; falling back to tileset transform", meta
            )
            data = {}
        lat = data.get("centroid_lat")
        lng = data.get("centroid_lng")
        if lat is not None and lng is not None:
            return (float(lat), float(lng))

    # ponytail: .splat positions are local meters — NOT coordinates. Treating
    # them as lat/lng once gave a real block Madrid as its "centroid" and
    # poisoned its h3 index; only trust an explicit anchor or the tileset.
    tileset = block_path / "tileset.json"
    if tileset.exists():
        try:
            root = json.loads(tileset.read_text()).get("root", {})
            # column-major 4x4; elements 12-14 are the ECEF translation
            t = root["transform"]
            return ecef_to_wgs84(t[12], t[13], t[14])
        except (json.JSONDecodeError, OSError, KeyError, TypeError,
                IndexError, AttributeError):
            logger.warning("Could not read georeference from %s", tileset)

    return (None, None)
