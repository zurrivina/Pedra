import json

import pytest

from app import database, models
from app.sync_service import FileSyncService
from tests.conftest import _auth_headers

T = {"translate": [1.5, -2, 3], "rotate": [0, 90, 0], "scale": 1.2}


@pytest.fixture()
def models_dir(tmp_path, monkeypatch):
    root = (tmp_path / "models").resolve()
    root.mkdir()
    monkeypatch.setattr(database, "MODELS_DIR", root)
    return root


@pytest.fixture()
def block(db_session, models_dir):
    d = models_dir / "sch" / "sec" / "blk"
    d.mkdir(parents=True)
    (d / "metadata.json").write_text(json.dumps(
        {"centroid_lat": 43.3, "centroid_lng": -8.9, "crs": "EPSG:25829"}))
    (d / "problems.json").write_text("[]")
    FileSyncService(base_path=str(models_dir)).scan_and_sync(db_session)
    return db_session.query(models.Block).one()


def test_put_get_roundtrip_preserves_metadata(client, admin_headers, block, models_dir):
    r = client.put(f"/api/v1/blocks/{block.id}/transform", json=T, headers=admin_headers)
    assert r.status_code == 200
    assert r.json()["transform"] == T
    assert client.get(f"/api/v1/blocks/{block.id}").json()["transform"] == T
    assert client.get("/api/v1/blocks/").json()[0]["transform"] == T
    meta = json.loads((models_dir / "sch/sec/blk/metadata.json").read_text())
    assert meta["crs"] == "EPSG:25829" and meta["centroid_lat"] == 43.3


def test_no_transform_is_null(client, block):
    assert client.get(f"/api/v1/blocks/{block.id}").json()["transform"] is None


def test_sync_keeps_transform_and_centroid(client, admin_headers, block, db_session, models_dir):
    before = (block.centroid_lat, block.centroid_lng, block.h3_index)
    client.put(f"/api/v1/blocks/{block.id}/transform", json=T, headers=admin_headers)
    FileSyncService(base_path=str(models_dir)).scan_and_sync(db_session)
    db_session.refresh(block)
    assert (block.centroid_lat, block.centroid_lng, block.h3_index) == before
    assert client.get(f"/api/v1/blocks/{block.id}").json()["transform"] == T


def test_put_creates_metadata_if_missing(client, admin_headers, block, models_dir):
    (models_dir / "sch/sec/blk/metadata.json").unlink()
    r = client.put(f"/api/v1/blocks/{block.id}/transform", json=T, headers=admin_headers)
    assert r.status_code == 200
    assert json.loads((models_dir / "sch/sec/blk/metadata.json").read_text()) == {"transform": T}


def test_auth_required(client, block):
    url = f"/api/v1/blocks/{block.id}/transform"
    assert client.put(url, json=T).status_code == 401
    h = _auth_headers(client, name="plain")
    assert client.put(url, json=T, headers=h).status_code == 403


@pytest.mark.parametrize("bad", [
    {**T, "scale": 0}, {**T, "scale": -1}, {**T, "translate": [1, 2]},
    {**T, "rotate": ["a", 0, 0]},
])
def test_invalid_422(client, admin_headers, block, bad):
    assert client.put(f"/api/v1/blocks/{block.id}/transform", json=bad, headers=admin_headers).status_code == 422


def test_non_finite_422(client, admin_headers, block):
    raw = '{"translate":[NaN,0,0],"rotate":[0,0,0],"scale":1}'
    r = client.put(f"/api/v1/blocks/{block.id}/transform", content=raw,
                   headers={**admin_headers, "Content-Type": "application/json"})
    assert r.status_code == 422


def test_unknown_block_404(client, admin_headers):
    r = client.put("/api/v1/blocks/00000000-0000-0000-0000-000000000000/transform", json=T, headers=admin_headers)
    assert r.status_code == 404


def test_escaping_path_400(client, admin_headers, block, db_session):
    block.model_path = "../../etc"
    db_session.commit()
    assert client.put(f"/api/v1/blocks/{block.id}/transform", json=T, headers=admin_headers).status_code == 400
    assert client.get(f"/api/v1/blocks/{block.id}").json()["transform"] is None


# --- baking into the .glb ---------------------------------------------------

import struct  # noqa: E402

from app import glb  # noqa: E402

BIN = b"\x01\x02\x03\x04" * 4


def _write_glb(path, gltf):
    j = json.dumps(gltf).encode()
    j += b" " * (-len(j) % 4)
    path.write_bytes(struct.pack("<4sII", b"glTF", 2, 28 + len(j) + len(BIN))
                     + struct.pack("<I4s", len(j), b"JSON") + j
                     + struct.pack("<I4s", len(BIN), b"BIN\0") + BIN)


def _read_glb(path):
    data = path.read_bytes()
    n = struct.unpack_from("<I", data, 12)[0]
    assert struct.unpack_from("<I", data, 8)[0] == len(data)
    return json.loads(data[20:20 + n]), data[20 + n:]


def _apply(col_major, v):
    return [sum(col_major[j * 4 + i] * (list(v) + [1])[j] for j in range(4)) for i in range(3)]


@pytest.fixture()
def model(block, models_dir):
    p = models_dir / "sch/sec/blk/model.glb"
    _write_glb(p, {"asset": {"version": "2.0"}, "scene": 0, "scenes": [{"nodes": [0]}],
                   "nodes": [{"name": "geometry_0", "mesh": 0}]})
    return p


def test_put_bakes_wrapper_node_and_keeps_bin(client, admin_headers, block, model):
    assert client.put(f"/api/v1/blocks/{block.id}/transform", json=T, headers=admin_headers).status_code == 200
    gltf, rest = _read_glb(model)
    root = gltf["nodes"][gltf["scenes"][0]["nodes"][0]]
    assert gltf["scenes"][0]["nodes"] == [1]
    assert root["name"] == "pedra_transform" and root["children"] == [0]
    assert root["matrix"] == pytest.approx(glb.baked_matrix(T))
    assert rest.endswith(BIN)


def test_put_twice_replaces_matrix(client, admin_headers, block, model):
    url = f"/api/v1/blocks/{block.id}/transform"
    client.put(url, json=T, headers=admin_headers)
    ident = {"translate": [0, 0, 0], "rotate": [0, 0, 0], "scale": 1}
    client.put(url, json=ident, headers=admin_headers)
    gltf, _ = _read_glb(model)
    assert len(gltf["nodes"]) == 2
    assert gltf["nodes"][1]["matrix"] == pytest.approx([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])


def test_put_replaces_trs_left_by_optimize(client, admin_headers, block, models_dir):
    p = models_dir / "sch/sec/blk/model.opt.glb"
    _write_glb(p, {"asset": {"version": "2.0"}, "scenes": [{"nodes": [1]}], "nodes": [
        {"name": "geometry_0", "mesh": 0},
        {"name": "pedra_transform", "translation": [1, 2, 3], "scale": [2, 2, 2], "children": [0]}]})
    client.put(f"/api/v1/blocks/{block.id}/transform", json=T, headers=admin_headers)
    gltf, _ = _read_glb(p)
    assert gltf["scenes"][0]["nodes"] == [1]
    assert set(gltf["nodes"][1]) == {"name", "children", "matrix"}


def test_not_a_glb_400(client, admin_headers, block, models_dir):
    (models_dir / "sch/sec/blk/model.glb").write_bytes(b"nope")
    r = client.put(f"/api/v1/blocks/{block.id}/transform", json=T, headers=admin_headers)
    assert r.status_code == 400
    assert client.get(f"/api/v1/blocks/{block.id}").json()["transform"] is None


def test_transform_matrix_matches_frontend_pose():
    # Same cases as transformToMatrix in frontend/src/test/modelLayer.test.ts.
    m = lambda t: [x for col in zip(*glb.transform_matrix(t)) for x in col]  # noqa: E731
    assert _apply(m({"translate": [2, 3, 5], "rotate": [0, 0, 0], "scale": 1}), (0, 0, 0)) == [2, 3, -5]
    assert _apply(m({"translate": [0, 0, 0], "rotate": [0, 90, 0], "scale": 1}), (1, 0, 0)) == pytest.approx([0, 0, -1])
    assert _apply(m({"translate": [10, 0, 0], "rotate": [0, 0, 0], "scale": 2}), (1, 1, 1)) == [12, 2, 2]


def test_baked_matrix_keeps_lift_outside():
    # Frontend: M · lift · v before baking == lift · W · v after baking.
    lift = lambda p: [p[0], p[1] + glb.ALT_OFFSET, p[2]]  # noqa: E731
    m = [x for col in zip(*glb.transform_matrix(T)) for x in col]
    v = (0.3, -1.2, 2.5)
    assert lift(_apply(glb.baked_matrix(T), v)) == pytest.approx(_apply(m, lift(v)))
