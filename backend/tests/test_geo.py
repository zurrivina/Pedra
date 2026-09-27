import json
import logging
import struct

import pytest

from app.geo import block_geo

# Real tileset.json root transform translation (ECEF meters) taken from
# 3dmodels/mens/principal/biplano. Converted to WGS84 it gives≈
# (43.32056, -8.90623), matching that block's problems.json GPS tracks
# within ~2 m.
ECEF_TRANSLATION = (4591618.757902852, -719539.9961334856, 4353538.0216436405)


def _write_tileset(path, translation=ECEF_TRANSLATION):
    transform = [
        0.1857814151244285, 1.1855316384619854, -1.3322676295501856e-16, 0,
        -0.813368904259073, 0.12746081264224474, 0.8730319391780395, 0,
        0.8625058210694903, -0.13516092425776713, 0.8232953499048979, 0,
        translation[0], translation[1], translation[2], 1,
    ]
    (path / "tileset.json").write_text(
        json.dumps({"root": {"transform": transform}})
    )


def _write_splat(path, position):
    path.write_bytes(
        struct.pack("<3f", *position)
        + struct.pack("<3f", 1.0, 1.0, 1.0)
        + struct.pack("<4B", 255, 255, 255, 255)
        + struct.pack("<4B", 0, 0, 0, 0)
    )


def test_block_geo_from_tileset_ecef(tmp_path):
    """WebODM georeferences blocks via the tileset's ECEF transform."""
    _write_tileset(tmp_path)
    lat, lng = block_geo(tmp_path)
    assert lat == pytest.approx(43.32056, abs=1e-4)
    assert lng == pytest.approx(-8.90623, abs=1e-4)


def test_block_geo_metadata_anchor_wins(tmp_path):
    (tmp_path / "metadata.json").write_text(
        json.dumps({"centroid_lat": 1.5, "centroid_lng": 2.5})
    )
    _write_tileset(tmp_path)
    assert block_geo(tmp_path) == (1.5, 2.5)


def test_block_geo_warns_on_corrupt_metadata(tmp_path, caplog):
    """Corrupt metadata.json must not be swallowed silently: warn and fall back."""
    (tmp_path / "metadata.json").write_text("{not json")
    _write_tileset(tmp_path)

    with caplog.at_level(logging.WARNING):
        lat, lng = block_geo(tmp_path)

    assert lat == pytest.approx(43.32056, abs=1e-4)
    assert any(r.levelname == "WARNING" for r in caplog.records)


def test_block_geo_ignores_local_splat(tmp_path):
    """Splat positions are local meters, not lat/lng. Treating them as
    coordinates produced garbage centroids (a real block landed in Madrid)
    that poisoned its h3 index and the viewer's map centering."""
    _write_splat(tmp_path / "model.splat", (40.4, -3.7, 100.0))
    assert block_geo(tmp_path) == (None, None)
