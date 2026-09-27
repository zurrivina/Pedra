import logging
import struct
from pathlib import Path
from typing import Tuple

logger = logging.getLogger(__name__)

# Standard antimatter15/splat format: 32 bytes per gaussian
#   position : 3x float32 (x, y, z)
#   scale    : 3x float32
#   color    : 4x uint8   (rgba)
#   rotation : 4x uint8   (packed quaternion)
_GAUSSIAN = struct.Struct("<3f3f4B4B")
_GAUSSIAN_SIZE = _GAUSSIAN.size


def read_splat_centroid(path) -> Tuple[float, float, float]:
    """Return the mean position (x, y, z) of all gaussians in a .splat file.

    Coordinates are in the model's local/georeferenced coordinate system.
    """
    data = Path(path).read_bytes()
    n, trailing = divmod(len(data), _GAUSSIAN_SIZE)
    if trailing:
        logger.warning(
            "Splat file %s has %d trailing bytes (truncated write?); ignoring them",
            path, trailing,
        )
    if n == 0:
        return (0.0, 0.0, 0.0)

    sx = sy = sz = 0.0
    for x, y, z, *_ in _GAUSSIAN.iter_unpack(data[: n * _GAUSSIAN_SIZE]):
        sx += x
        sy += y
        sz += z

    return (sx / n, sy / n, sz / n)
