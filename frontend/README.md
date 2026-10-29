# Pedra Frontend

## Purpose

React + Vite UI for Pedra, consuming backend APIs to list and manage climbing guide entities.

## Technologies and Versions

- Node.js 18+ / npm
- React 18.2.0
- Vite 8.x (vitest + jsdom for tests, ESLint)
- TypeScript 5.x (strict)
- MapLibre GL 5.x (2D basemap, replaced Leaflet)
- three.js 0.185 (3D model/route rendering as a MapLibre custom layer)

## Project Structure

- `src/App.tsx` - `AuthProvider` > `ErrorBoundary` > `MapShell` (single full-screen map, no router)
- `src/services/api.ts` - API wrapper functions (raw `fetch()`)
- `src/services/wkt.ts` - WKT LINESTRINGZ parsing + grade colors
- `src/hooks/useAuth.ts` - auth hook
- `src/context/AuthContext.tsx` - auth state provider
- `src/components/MapShell.tsx` - map shell with detail and create/sync panels
- `src/map/` - H3 hexel data (`mapData.ts`) and the 3D viewer (`modelLayer.ts`, MapLibre + three.js custom layer)

## Setup and Run

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

## API Endpoint Configuration

Set API base URL in `frontend/.env`:

```
VITE_API_URL=http://localhost:10000/api/v1
VITE_MAPLIBRE_API_KEY=optional
```

## Usage

- `/` is the only route: browse schools/sectors/blocks on the map and open the 3D viewer from a block.
- Login/register and the admin tools (create school/sector/block, sync via `/sync/import`) are panels over the map; admin tools show only to admins.

## Authentication

- Login POST `/auth/token` (username/password form data)
- Register POST `/auth/register` (JSON)
- Token stored in localStorage as `pedra_access_token`
- Write actions are hidden unless the user is an admin; the backend enforces it

## Build, lint and test

```bash
npm run build   # tsc --noEmit + vite build
npm run lint    # eslint --max-warnings 0
npm run test    # vitest
```

## 3D viewer notes

- The `.glb` loads with plain `GLTFLoader` (no Draco/KTX2/meshopt decoders registered).
- Placement uses `maplibregl.MercatorCoordinate` in a three.js custom layer:
  the model is anchored at ground level, and route vertices are drawn at
  `altitude - min(route altitudes)` so both share the same plane (the basemap
  is a flat sea-level surface; absolute GPS heights would float near the
  horizon and break zooming).
- Materials are forced to `THREE.DoubleSide`: the placement matrix mirrors
  (determinant < 0), which inverts winding and would cull front faces.

