import json
import logging
from pathlib import Path
from typing import Optional, Tuple

from app.splat_reader import read_splat_centroid

logger = logging.getLogger(__name__)


def block_geo(block_path: Path) -> Tuple[Optional[float], Optional[float]]:
    """Return (lat, lng) for a block, derived from its model.

    Strategy (agreed C with fallback A):
      - metadata.json: if it carries `centroid_lat`/`centroid_lng` (GPS anchor),
        use them directly (fallback A).
      - otherwise, if a .splat is present, compute its centroid. It is assumed
        georeferenced (WebODM) and its xyz map directly to (lat, lng, alt).
    Returns (None, None) when no location can be determined.
    """
    meta = block_path / "metadata.json"
    if meta.exists():
        try:
            data = json.loads(meta.read_text())
        except (json.JSONDecodeError, OSError):
            logger.warning("Could not parse %s; falling back to splat centroid", meta)
            data = {}
        lat = data.get("centroid_lat")
        lng = data.get("centroid_lng")
        if lat is not None and lng is not None:
            return (float(lat), float(lng))

    # ponytail: assume WebODM splats are georeferenced so model xyz == lat/lng.
    # Real WebODM uses UTM/ECEF; revisit with a proper transform + metadata
    # when real splats with a known SRS land in the repo.
    for splat in block_path.glob("*.splat"):
        x, y, z = read_splat_centroid(splat)
        if x != 0 or y != 0:
            return (float(x), float(y))

    return (None, None)
