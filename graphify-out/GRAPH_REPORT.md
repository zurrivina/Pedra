# Graph Report - Pedra  (2026-10-31)

## Corpus Check
- Corpus is ~19,353 words - fits in a single context window. You may not need a graph.

## Summary
- 570 nodes · 1186 edges · 30 communities (19 shown, 11 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 46 edges (avg confidence: 0.87)
- Token cost: 1,200 input · 120 output

## Community Hubs (Navigation)
- Frontend Components & Tests
- Auth & CRUD Endpoints
- Architecture Docs
- Frontend Dependencies
- Sync Import & Model Serving
- CI Workflow
- Geo Centroid Math
- Problems JSON Parsing
- API Tests
- TS Config
- Auth Guards & Routers
- 3D Model Layer
- Auth Tests
- ORM Models & CLI
- App Entrypoint & Lifespan
- Test Fixtures
- Docker Compose
- Error Boundary
- TS Node Config
- Block Read Endpoints
- DB Lock Test
- Model Optimize Script
- Auth Me Endpoint
- Vite Logo
- Backend Package

## God Nodes (most connected - your core abstractions)
1. `FileSyncService` - 26 edges
2. `MapShell()` - 23 edges
3. `load_problems()` - 18 edges
4. `compilerOptions` - 16 edges
5. `react` - 15 edges
6. `throwApiError()` - 14 edges
7. `block_geo()` - 12 edges
8. `vitest` - 12 edges
9. `Block` - 11 edges
10. `get_db()` - 10 edges

## Surprising Connections (you probably didn't know these)
- `Admin-only writes via get_current_admin` --conceptually_related_to--> `make-admin CLI promotion command`  [INFERRED]
  AGENTS.md → backend/README.md
- `FastAPI + DuckDB + SQLAlchemy backend` --conceptually_related_to--> `FastAPI + DuckDB REST API`  [INFERRED]
  AGENTS.md → backend/README.md
- `React 18 + Vite 8 + TypeScript 5 frontend` --conceptually_related_to--> `Pedra React + Vite frontend`  [INFERRED]
  AGENTS.md → frontend/README.md
- `Sync import (files as source of truth)` --conceptually_related_to--> `app/sync_service.py (imports 3dmodels into DB)`  [INFERRED]
  AGENTS.md → backend/README.md
- `Block centroid derivation` --conceptually_related_to--> `app/geo.py (block location and H3)`  [INFERRED]
  AGENTS.md → backend/README.md

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Admin write authorization flow** — agents_jwt_auth, agents_admin_guard, agents_public_protected_routes, backend_readme_make_admin, frontend_readme_token_localstorage, frontend_readme_auth_context [INFERRED 0.75]
- **3D viewer placement pipeline** — agents_model_layer, agents_glb_loader_plain, agents_altitude_normalisation, agents_double_side_materials, agents_wkt_route_linestringz [INFERRED 0.75]
- **Sync import flow from 3dmodels to DB** — agents_sync_import, backend_readme_sync_service, backend_readme_problems_reader, backend_readme_geo, backend_readme_derived_db [INFERRED 0.75]

## Communities (30 total, 11 thin omitted)

### Community 0 - "Frontend Components & Tests"
Cohesion: 0.06
Nodes (78): @testing-library/react@^14.0.0, App(), BlockPanel(), CreateBlockPanel(), CreateSchoolPanel(), CreateSectorPanel(), HexelMenu(), HexelMenuProps (+70 more)

### Community 1 - "Auth & CRUD Endpoints"
Cohesion: 0.05
Nodes (44): authenticate_user(), get_current_user(), login_for_access_token(), register(), create_block(), create_school(), read_school(), read_schools() (+36 more)

### Community 2 - "Architecture Docs"
Cohesion: 0.05
Nodes (42): Admin-only writes via get_current_admin, FastAPI + DuckDB + SQLAlchemy backend, Block centroid derivation, CORS_ORIGINS configuration, React 18 + Vite 8 + TypeScript 5 frontend, H3 hexel navigation, JWT auth (OAuth2PasswordBearer, pedra_access_token), map.addLayer inside map.on('load') (+34 more)

### Community 3 - "Frontend Dependencies"
Cohesion: 0.05
Nodes (46): dependencies, h3-js@^4.5.0, maplibre-gl@^5.24.0, react@^18.2.0, react-dom@^18.2.0, three@^0.185.1, devDependencies, eslint@^8.45.0 (+38 more)

### Community 4 - "Sync Import & Model Serving"
Cohesion: 0.08
Nodes (16): get_block_model(), import_filesystem_entities(), FileSyncService, test_block_model_endpoint_404_when_block_has_no_glb(), test_block_model_endpoint_prefers_optimized_glb(), test_block_model_endpoint_returns_glb_url(), test_block_routes_endpoint_returns_synced_routes(), _setup_db() (+8 more)

### Community 5 - "CI Workflow"
Cohesion: 0.08
Nodes (30): defaults, runs-on, steps, run, env, runs-on, steps, SECRET_KEY (+22 more)

### Community 6 - "Geo Centroid Math"
Cohesion: 0.13
Nodes (10): block_geo(), ecef_to_wgs84(), test_block_geo_from_tileset_ecef(), test_block_geo_ignores_local_splat(), test_block_geo_metadata_anchor_wins(), test_block_geo_warns_on_corrupt_metadata(), _write_splat(), _write_tileset() (+2 more)

### Community 7 - "Problems JSON Parsing"
Cohesion: 0.25
Nodes (14): load_problems(), _normalize(), _positions_to_wkt(), test_empty_positions_no_geometry(), test_load_problems_empty_file(), test_load_problems_lenght_typo(), test_load_problems_missing_file(), test_load_problems_name_field() (+6 more)

### Community 8 - "API Tests"
Cohesion: 0.12
Nodes (7): _auth_headers(), test_block_model_endpoint_falls_back_to_root_tile(), test_default_uploads_dir_points_at_repo_3dmodels(), test_inactive_user_gets_401(), test_me_returns_is_admin(), test_non_admin_gets_403_on_writes(), test_register_validates_username_and_password()

### Community 9 - "TS Config"
Cohesion: 0.11
Nodes (18): compilerOptions, allowImportingTsExtensions, isolatedModules, jsx, lib, module, moduleResolution, noEmit (+10 more)

### Community 10 - "Auth Guards & Routers"
Cohesion: 0.34
Nodes (4): get_current_admin(), get_password_hash(), verify_password(), get_db()

### Community 11 - "3D Model Layer"
Cohesion: 0.24
Nodes (11): createModelLayer(), clear(), load(), gltfLoader, ModelLayer, ModelRequest, toLocalPoint(), Route (+3 more)

### Community 12 - "Auth Tests"
Cohesion: 0.18
Nodes (4): create_access_token(), test_import_fails_without_secret_key(), test_protected_post_with_bad_token_is_401(), test_protected_post_without_token_is_401()

### Community 13 - "ORM Models & CLI"
Cohesion: 0.29
Nodes (7): main(), Block, Route, School, Sector, User, test_cli_make_admin()

### Community 14 - "App Entrypoint & Lifespan"
Cohesion: 0.22
Nodes (3): health(), lifespan(), root()

### Community 15 - "Test Fixtures"
Cohesion: 0.33
Nodes (4): admin_headers(), _cleanup_test_root(), client(), db_session()

### Community 16 - "Docker Compose"
Cohesion: 0.25
Nodes (7): build, environment, ports, restart, volumes, services, backend

### Community 18 - "TS Node Config"
Cohesion: 0.25
Nodes (7): compilerOptions, allowSyntheticDefaultImports, composite, module, moduleResolution, skipLibCheck, include

### Community 19 - "Block Read Endpoints"
Cohesion: 0.60
Nodes (3): read_block(), read_block_routes(), read_blocks()

## Knowledge Gaps
- **13 isolated node(s):** `pedra-backend`, `LC_ALL`, `Terrain style (PNOA raster + Mapterhorn DEM)`, `map.addLayer inside map.on('load')`, `Public vs protected routes` (+8 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 178 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **11 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `FileSyncService` connect `Sync Import & Model Serving` to `API Tests`, `Auth Guards & Routers`, `Sync Service Imports`?**
  _High betweenness centrality (0.024) - this node is a cross-community bridge._
- **What connects `pedra-backend`, `LC_ALL`, `Terrain style (PNOA raster + Mapterhorn DEM)` to the rest of the system?**
  _13 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Frontend Components & Tests` be split into smaller, more focused modules?**
  _Cohesion score 0.05638536221060493 - nodes in this community are weakly interconnected._
- **Why does `react` connect `Frontend Components & Tests` to `Error Boundary`, `Frontend Dependencies`?**
  _High betweenness centrality (0.013) - this node is a cross-community bridge._
- **Should `Auth & CRUD Endpoints` be split into smaller, more focused modules?**
  _Cohesion score 0.050239234449760764 - nodes in this community are weakly interconnected._
- **Why does `vitest` connect `Frontend Components & Tests` to `3D Model Layer`, `Error Boundary`, `Frontend Dependencies`?**
  _High betweenness centrality (0.013) - this node is a cross-community bridge._
- **Should `Architecture Docs` be split into smaller, more focused modules?**
  _Cohesion score 0.05142857142857143 - nodes in this community are weakly interconnected._