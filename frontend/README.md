# Pedra Frontend

## Purpose

React + Vite UI for Pedra, consuming backend APIs to list and manage climbing guide entities.

## Technologies and Versions

- Node.js 18+ / npm
- React 18.2.0
- Vite 4.4.5
- TypeScript 5.0.2
- react-router-dom 7.13.2
- Leaflet 1.9.4
- react-leaflet 4.2.1

## Project Structure

- `src/App.tsx` - router and app layout
- `src/services/api.ts` - API wrapper functions
- `src/hooks/useAuth.ts` - auth hook
- `src/context/AuthContext.tsx` - auth state provider
- `src/components/ProtectedRoute.tsx` - auth guard
- `src/pages/` - list and detail views plus forms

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
- `/sync` - filesystem sync via `/sync/import`
- `/create-school`, `/create-sector`, `/create-block` (protected)
- `/login`, `/register`

## Authentication

- Login POST `/auth/token` (username/password form data)
- Register POST `/auth/register` (JSON)
- Token stored in localStorage as `pedra_access_token`
- Protected route component checks auth context

## Build

```bash
npm run build
```

## Test

```bash
npx tsc --noEmit
```

