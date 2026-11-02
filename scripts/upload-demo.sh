#!/usr/bin/env bash
# Build a user-less demo DB and upload it plus every model.opt.glb to Cloudflare R2.
# Runbook: docs/demo-deploy.md. Needs `npx wrangler login` (or CLOUDFLARE_API_TOKEN) once.
# wrangler pinned to 4.85.0: last release that still runs on Node 20 (later ones need 22).
set -euo pipefail
BUCKET="${R2_BUCKET:?set R2_BUCKET to the R2 bucket name}"
cd "$(dirname "$0")/.."

# Fresh DB with the catalog only: the users table stays empty, so the file is safe to make public.
rm -f databases/demo.duckdb
(cd backend && DATABASE_URL="duckdb:///$PWD/../databases/demo.duckdb" SECRET_KEY=unused poetry run python -m app.cli sync)

put() { npx --yes wrangler@4.85.0 r2 object put "$BUCKET/$1" --file "$2" --content-type "$3" --remote; }
put demo.duckdb databases/demo.duckdb application/octet-stream
find 3dmodels -name model.opt.glb | while read -r f; do put "${f#3dmodels/}" "$f" model/gltf-binary; done
