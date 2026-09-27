# Pedra Frontend

## Purpose

React + Vite UI for Pedra, consuming backend APIs to list and manage climbing guide entities.

## Technologies and Versions

- Node.js 18+ / npm
- React 18.2.0
- Vite 8.x (vitest + jsdom for tests, ESLint)
- TypeScript 5.x (strict)
- react-router-dom 7.13.2
- MapLibre GL 5.x (2D basemap, replaced Leaflet)
- three.js 0.185 (3D model/route rendering as a MapLibre custom layer)

## Project Structure

- `src/App.tsx` - router and app layout
- `src/services/api.ts` - API wrapper functions (raw `fetch()`)
- `src/services/wkt.ts` - WKT LINESTRINGZ parsing + grade colors
- `src/hooks/useAuth.ts` - auth hook
- `src/context/AuthContext.tsx` - auth state provider
- `src/components/ProtectedRoute.tsx` - auth guard
- `src/pages/` - list and detail views plus forms
- `src/pages/BlockViewer.tsx` - 3D viewer (MapLibre + three.js custom layer)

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

- `/schools` - schools list
- `/sectors` - sectors list
- `/blocks` - blocks list
- `/blocks/:blockId/viewer` - 3D viewer (model + route overlays)
- `/sync` - filesystem sync via `/sync/import`
- `/create-school`, `/create-sector`, `/create-block` (protected)
- `/login`, `/register`

## Authentication

- Login POST `/auth/token` (username/password form data)
- Register POST `/auth/register` (JSON)
- Token stored in localStorage as `pedra_access_token`
- Protected route component checks auth context

## Build, lint and test

```bash
npm run build   # tsc --noEmit + vite build
npm run lint    # eslint --max-warnings 0
npm run test    # vitest
```

## 3D viewer notes

- The `.glb` loads with `GLTFLoader` plus bundled `DRACOLoader`/`KTX2Loader`
  (no CDN dependencies). Textures transcode via KTX2 (Basis).
- Placement uses `maplibregl.MercatorCoordinate` in a three.js custom layer:
  the model is anchored at ground level, and route vertices are drawn at
  `altitude - min(route altitudes)` so both share the same plane (the basemap
  is a flat sea-level surface; absolute GPS heights would float near the
  horizon and break zooming).
- Materials are forced to `THREE.DoubleSide`: the placement matrix mirrors
  (determinant < 0), which inverts winding and would cull front faces.

