#!/usr/bin/env bash
# Build the static demo (frontend + exported JSON + models) and upload it to Cloudflare Pages.
# Runbook: docs/demo-deploy.md. Needs `npx wrangler login` (or CLOUDFLARE_API_TOKEN) once.
# wrangler pinned to 4.85.0: last release that still runs on Node 20 (later ones need 22).
set -euo pipefail
PROJECT="${PAGES_PROJECT:-pedra-demo}"
cd "$(dirname "$0")/.."

rm -rf frontend/dist
(cd frontend && VITE_DATA_URL=/data npm run build)
(cd backend && poetry run python ../scripts/export_static.py ../frontend/dist/data)
[ "${1:-}" = "--build-only" ] && exit 0
npx --yes wrangler@4.85.0 pages deploy frontend/dist --project-name "$PROJECT" --branch main --commit-dirty=true
