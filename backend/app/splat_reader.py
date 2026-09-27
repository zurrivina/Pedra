import struct
from pathlib import Path
from typing import Tuple

# Standard antimatter15/splat format: 32 bytes per gaussian
#   position    : 3x float32 (x, y, z)
#   scale       : 3x float32
#   color       : 4x uint8   (rgba)
#   rotation    : 4x float32 (quaternion)
_GAUSSIAN_SIZE = 32


def read_splat_centroid(path) -> Tuple[float, float, float]:
    """Return the mean position (x, y, z) of all gaussians in a .splat file.

    Coordinates are in the model's local/georeferenced coordinate system.
    """
    data = Path(path).read_bytes()
    n = len(data) // _GAUSSIAN_SIZE
    if n == 0:
        return (0.0, 0.0, 0.0)

    sx = sy = sz = 0.0
    for i in range(n):
        offset = i * _GAUSSIAN_SIZE
        x, y, z = struct.unpack_from("<3f", data, offset)
        sx += x
        sy += y
        sz += z

    return (sx / n, sy / n, sz / n)
