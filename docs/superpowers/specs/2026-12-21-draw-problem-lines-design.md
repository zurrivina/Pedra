# Design: draw problem lines by clicking on the 3D model (#47)

Status: proposal for owner review. No code in this PR.

## Goal

An admin draws a problem's line directly on the loaded block model; saving stores it as `positions` so it reloads as a WKT `LINESTRINGZ` lying on the model surface (acceptance of #47).

## Current state (verified in code)

- `frontend/src/map/modelLayer.ts` renders one block: a `THREE.Scene` rotated `X +90deg` (x=east, y=up, z=south), placed per frame in `render()` with a camera whose projection matrix is `mainMatrix * T(origin) * S(scale, -scale, scale)`. The model sits in `mg` (`modelGroup`, identity matrix, `bakedInverse` only used by the adjust preview) with `model.position.y = ALT_OFFSET (0.5)`. Routes are `THREE.Line`s built by `toLocalPoint(wkt vertex, [lng, lat], minRouteAlt)`.
- The transform saved for the block is **baked into the .glb** (`pedra_transform` node, `backend/app/glb.py`), so the loaded meshes already carry it. Raycasting needs no extra matrix, except while the adjust preview is active (then `modelGroup.matrix != identity`).
- Backend already supports geometry writes: `POST /blocks/{id}/routes` and `PATCH /routes/{id}` accept `positions: [{lat, lon, height}]`; they write `problems.json` first, then the DB (`_normalize` turns positions into the `LINESTRINGZ` geometry via `problems_reader._positions_to_wkt`: `"lon lat height"` per vertex). `BlockPanel.tsx` already has the create/edit form and says "positions are never sent on edit: the drawing tool owns geometry"; it shows the vertex count. `RouteInput` in `services/api.ts` already has `positions`.
- Map click navigation lives in `MapShell.tsx` (`map.on('click', handleClick)`); the adjust mode (`AdjustModelPanel`) is the precedent for a modal editing tool.

## UX flow

1. Admin loads a block's model (existing), opens a route in `BlockPanel` and presses "Draw line" (new or existing route). Disabled while adjusting the model, and when the block lacks the altitude reference (see below).
2. Drawing mode: hex/entity click navigation off, cursor crosshair, a small toolbar (Undo, Finish, Cancel) like `AdjustModelPanel`. Camera drag/zoom/pitch stay active (a click is a press/release with < 4 px movement; anything else is a camera gesture).
3. Click on the model adds a vertex at the ray hit; the polyline and vertex handles (small spheres, fixed screen size) update live. Drag a handle to move it (disable map drag while the pointer is on a handle), click a handle to delete it. Click on empty sky/terrain does nothing.
4. Finish: needs >= 2 vertices; sends `positions` through `updateRoute`/`createRoute` and reloads the block routes (`onRoutesChanged`). Cancel restores the previous line. Esc = Cancel, Ctrl+Z = Undo.

## Raycasting

- Build a `THREE.Raycaster` from the pointer: NDC from the canvas rect; set `camera.projectionMatrixInverse = projection.clone().invert()` using the same matrix `render()` computes (store it in a module variable at each render, or recompute it from `map.transform` on demand), then `raycaster.setFromCamera(ndc, camera)`. The camera has an identity world matrix, so the ray is in "scene parent" space and meshes' `matrixWorld` (including the scene's X rotation) apply as usual.
- Intersect `modelGroup.children` recursively, `first hit`. Because the baked transform is already in the geometry and `modelGroup.matrix` is identity outside adjust mode, no extra matrix is needed. Guard: refuse drawing while `modelGroup.matrix` is not identity.
- Convert the hit to scene-local metres with `scene.worldToLocal(hit.point.clone())` (undoes the X rotation): `(x east, y up, z south)`, the same frame `toLocalPoint` produces. The 0.5 m `ALT_OFFSET` is already inside `y` (the model is lifted, the line is drawn at the same y), so what you click is exactly what renders.
- Perf: ~100k triangles after optimization; plain `intersectObject` is fine for click/drag events (no per-frame ray). If drag feels slow, add `three-mesh-bvh` (dependency decision, not proposed now).
- Terrain is the basemap raster, not a mesh: not pickable, which is wanted.

## Local metres -> lon/lat/height

Inverse of `toLocalPoint`, exact up to float error (same origin scale as render):

```
originMerc = MercatorCoordinate.fromLngLat(origin)
scale      = originMerc.meterInMercatorCoordinateUnits()
merc       = new MercatorCoordinate(originMerc.x + x*scale, originMerc.y + z*scale, 0)   // z positive = south
{lng, lat} = merc.toLngLat()
height     = altRef + y
```

Put it next to `toLocalPoint` as `fromLocalPoint` (pure function, unit-tested).

## Altitude reference

Issue #47 decided: `altRef = metadata.json origin_utm[2]`; render every route as `alt - altRef` instead of `alt - min(route alts)`; existing GPS routes get their heights corrected in `problems.json` with a one-off script. Findings relevant to this design:

- Today rendering uses `minRouteAlt` per block, so a drawn line saved with `altRef + y` would render shifted (min changes whenever a route is added). The `altRef` change is therefore a **prerequisite**, not optional.
- `origin_utm` is not read anywhere in the backend (`geo.py` only uses the anchor/tileset). Block responses would need a new field, e.g. `alt_ref` (from `metadata.json`), `null` when absent (those blocks keep the min-based fallback and cannot be drawn on). This changes the API schema and `GET /blocks` output.
- `ALT_OFFSET` (0.5 m) sits in `y`; stored heights silently include it. If `ALT_OFFSET` changes, all drawn lines shift against the model. Option: store `altRef + y - ALT_OFFSET` and add it back on render (routes then follow the model if the offset is tuned). Recommended, small cost; to confirm.
- The ~31 m GPS gap on `mens/principal/biplano` (issue data check) must be fixed in the data before this ships, otherwise old and new lines render at different heights.

## API

No new endpoint. `PATCH /routes/{id}` with `{"positions": [...]}` (partial update; `exclude_unset` keeps other fields) and `POST /blocks/{id}/routes` for new routes with the form fields. Both are admin-only, write `problems.json` atomically then the DB, so `/sync/import` stays a no-op. Gap: `RouteUpdate.positions` has no minimum length; the frontend enforces >= 2 vertices. Could add `min_length=2` (when not empty) in the backend; open question. Clearing a line = `positions: []` (geometry becomes null).

## Options

A. **Raycast in `modelLayer.ts` + overlay objects in the same scene (recommended).** Add `startDrawing(opts)/stopDrawing()` to the `ModelLayer` API, with handles and preview line as scene objects in `currentGroup`; callbacks return the vertex list in `[lng, lat, height]` to React. React owns the toolbar and saving. Reuses the render frame, the loader group and the pose handling; one new pure function plus pointer handling.

B. **Raycast in React (MapShell) and draw the preview as a MapLibre GeoJSON line.** Simple preview, but the line lives in 2D map space, ignores terrain/model height and occlusion, and still needs the raycaster and inverse conversion. Worse acceptance fit.

C. **Click-less: edit numerically in the form** (paste/type lat, lon, height). Zero 3D work but defeats the purpose of #47.

Recommendation: A, in two PRs: (1) altitude reference prerequisites (`alt_ref` in the API, render by `alt - altRef` with fallback, data fix script); (2) drawing tool.

## Test plan

- Unit (vitest): `fromLocalPoint(toLocalPoint(p)) == p` within 1 cm for points 50 m from the origin, at the Spanish latitude of the data (required by #47); `altRef` render/store round trip.
- Unit: raycast helper on a small `THREE.Mesh` (a plane/box) with a known `Matrix4` and a hand-built camera: the hit point converts to the expected local coordinates, including a mirrored (det < 0) pose.
- Component: `BlockPanel` sends `positions` on Finish via `updateRoute`; Cancel sends nothing.
- Backend (pytest): `PATCH positions` rewrites `problems.json` and geometry; `min_length` rule if added; `alt_ref` read from `metadata.json`.
- Manual (WebGL cannot run in jsdom): draw on `mens/principal/biplano`, save, reload, line lies on the surface; drag/delete/undo; adjust-mode exclusion; mobile touch (tap vs drag).

## Open questions

1. Confirm the altitude convention (`altRef + y`, or minus `ALT_OFFSET`) and whether to add `alt_ref` to the block API.
2. Who owns the GPS height fix and when (blocks the visible result on old routes)?
3. Vertex spacing: free clicks only, or also densify/snap to the surface between clicks (a long segment can pass through concave geometry)? Proposal: free clicks only, no densify.
4. Mobile/touch: a long-press to add a vertex, or tap-only? Proposal: tap-only, handles >= 24 px hit area.
5. Add `min_length=2` on `positions` in the backend?
6. Should drawing also be possible on blocks without `origin_utm` using the min-based fallback? Proposal: no (heights would shift when routes change).
