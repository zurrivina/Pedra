import json
import logging
import os
import tempfile

from app.problems_reader import load_problems


def test_load_problems_name_field():
    data = [{"name": "Route A", "grade": "6a", "height": 4.0, "positions": [[40.0, -3.0, 100.0]]}]
    with tempfile.NamedTemporaryFile(mode="w", suffix=".json", delete=False) as f:
        json.dump(data, f)
        f.flush()
        result = load_problems(f.name)
    os.unlink(f.name)
    assert len(result) == 1
    assert result[0]["name"] == "Route A"
    assert result[0]["grade"] == "6a"
    assert result[0]["height"] == 4.0


def test_load_problems_nombre_field():
    data = [{"nombre": "Route B", "grade": "7a", "height": 5.0, "positions": [[40.1, -3.1, 110.0]]}]
    with tempfile.NamedTemporaryFile(mode="w", suffix=".json", delete=False) as f:
        json.dump(data, f)
        f.flush()
        result = load_problems(f.name)
    os.unlink(f.name)
    assert result[0]["name"] == "Route B"


def test_load_problems_lenght_typo():
    data = [{"name": "Route C", "grade": "5c", "lenght": 8.0, "height": 3.5, "positions": []}]
    with tempfile.NamedTemporaryFile(mode="w", suffix=".json", delete=False) as f:
        json.dump(data, f)
        f.flush()
        result = load_problems(f.name)
    os.unlink(f.name)
    assert result[0]["length"] == 8.0


def test_positions_to_wkt_line():
    positions = [[40.0, -3.0, 100.0], [40.1, -3.1, 110.0]]
    data = [{"name": "R", "positions": positions}]
    with tempfile.NamedTemporaryFile(mode="w", suffix=".json", delete=False) as f:
        json.dump(data, f)
        f.flush()
        result = load_problems(f.name)
    os.unlink(f.name)
    assert result[0]["geometry"] == "LINESTRINGZ(-3.0 40.0 100.0, -3.1 40.1 110.0)"


def test_positions_to_wkt_point():
    positions = [[40.0, -3.0, 100.0]]
    data = [{"name": "R", "positions": positions}]
    with tempfile.NamedTemporaryFile(mode="w", suffix=".json", delete=False) as f:
        json.dump(data, f)
        f.flush()
        result = load_problems(f.name)
    os.unlink(f.name)
    assert result[0]["geometry"] == "POINTZ(-3.0 40.0 100.0)"


def test_positions_as_dicts_real_format():
    """Real problems.json files use dict positions, not [lat, lon, alt] lists.

    Unpacking a dict yields its KEYS, so the old code produced the literal
    placeholder "LINESTRINGZ(lon lat height, ...)" in the DB.
    """
    positions = [
        {"lat": 43.32, "lon": -8.90, "height": 87.66},
        {"lat": 43.33, "lon": -8.91, "height": 88.15},
    ]
    data = [{"nombre": "R", "positions": positions}]
    with tempfile.NamedTemporaryFile(mode="w", suffix=".json", delete=False) as f:
        json.dump(data, f)
        f.flush()
        result = load_problems(f.name)
    os.unlink(f.name)
    assert result[0]["geometry"] == "LINESTRINGZ(-8.9 43.32 87.66, -8.91 43.33 88.15)"


def test_empty_positions_no_geometry():
    data = [{"name": "R", "positions": []}]
    with tempfile.NamedTemporaryFile(mode="w", suffix=".json", delete=False) as f:
        json.dump(data, f)
        f.flush()
        result = load_problems(f.name)
    os.unlink(f.name)
    assert result[0]["geometry"] is None


def test_load_problems_empty_file():
    with tempfile.NamedTemporaryFile(mode="w", suffix=".json", delete=False) as f:
        json.dump([], f)
        f.flush()
        result = load_problems(f.name)
    os.unlink(f.name)
    assert result == []


def test_load_problems_missing_file():
    result = load_problems("/nonexistent/path.json")
    assert result == []


def test_malformed_json_logs_warning(caplog, tmp_path):
    """A malformed problems.json must warn, not vanish silently."""
    p = tmp_path / "problems.json"
    p.write_text("{not json")

    with caplog.at_level(logging.WARNING):
        result = load_problems(str(p))

    assert result == []
    assert any("problems.json" in r.getMessage() for r in caplog.records)


def test_non_list_json_logs_warning(caplog, tmp_path):
    p = tmp_path / "problems.json"
    p.write_text('{"not": "a list"}')

    with caplog.at_level(logging.WARNING):
        result = load_problems(str(p))

    assert result == []
    assert any(r.levelname == "WARNING" for r in caplog.records)
