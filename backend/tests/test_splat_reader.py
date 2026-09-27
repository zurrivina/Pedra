import logging
import os
import struct
import tempfile

from app.splat_reader import read_splat_centroid, _GAUSSIAN_SIZE


def _write_splat(path, positions):
    buf = bytearray()
    for (x, y, z) in positions:
        # antimatter15/splat 32-byte gaussian: pos(12) scale(12) color(4) rot(4)
        buf += struct.pack("<3f", x, y, z)
        buf += struct.pack("<3f", 1.0, 1.0, 1.0)
        buf += struct.pack("<4B", 255, 255, 255, 255)
        buf += struct.pack("<4B", 0, 0, 0, 0)
    with open(path, "wb") as f:
        f.write(bytes(buf))


def test_read_splat_centroid():
    with tempfile.NamedTemporaryFile(suffix=".splat", delete=False) as f:
        path = f.name
    try:
        _write_splat(path, [(0.0, 0.0, 0.0), (10.0, 20.0, 30.0)])
        cx, cy, cz = read_splat_centroid(path)
        assert cx == 5.0
        assert cy == 10.0
        assert cz == 15.0
    finally:
        os.unlink(path)


def test_splat_size_constant():
    assert _GAUSSIAN_SIZE == 32


def test_read_splat_centroid_empty_file():
    with tempfile.NamedTemporaryFile(suffix=".splat", delete=False) as f:
        path = f.name
    try:
        assert read_splat_centroid(path) == (0.0, 0.0, 0.0)
    finally:
        os.unlink(path)


def test_truncated_splat_logs_warning(caplog, tmp_path):
    """Trailing bytes (truncated write) must warn, not read as a valid file."""
    path = tmp_path / "model.splat"
    _write_splat(str(path), [(0.0, 0.0, 0.0), (10.0, 20.0, 30.0)])
    with open(path, "ab") as f:
        f.write(b"\x01\x02\x03")

    with caplog.at_level(logging.WARNING):
        cx, cy, cz = read_splat_centroid(path)

    assert (cx, cy, cz) == (5.0, 10.0, 15.0)
    assert any("trailing" in r.getMessage() for r in caplog.records)
