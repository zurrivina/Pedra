import logging
import struct

import pytest

from app.geo import block_geo


def _write_splat(path, position):
    path.write_bytes(
        struct.pack("<3f", *position)
        + struct.pack("<3f", 1.0, 1.0, 1.0)
        + struct.pack("<4B", 255, 255, 255, 255)
        + struct.pack("<4B", 0, 0, 0, 0)
    )


def test_block_geo_warns_on_corrupt_metadata(tmp_path, caplog):
    """Corrupt metadata.json must not be swallowed silently: warn and fall back."""
    (tmp_path / "metadata.json").write_text("{not json")
    _write_splat(tmp_path / "model.splat", (40.4, -3.7, 100.0))

    with caplog.at_level(logging.WARNING):
        lat, lng = block_geo(tmp_path)

    assert (lat, lng) == pytest.approx((40.4, -3.7))
    assert any(r.levelname == "WARNING" for r in caplog.records)
