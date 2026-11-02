# Demo deploy (Cloudflare Pages, fully static)

Free, always-on, read-only demo (issue #40): no backend runs. `make demo-deploy` builds the
frontend with `VITE_DATA_URL=/data`, exports the public read API to `dist/data/` and uploads
everything to Cloudflare Pages.

```
dist/
  index.html, assets/          frontend build
  data/schools.json            GET /schools/
  data/sectors.json            GET /sectors/
  data/blocks.json             GET /blocks/
  data/blocks/<id>/routes.json GET /blocks/{id}/routes
  data/blocks/<id>/model.json  GET /blocks/{id}/model -> {"url": "3dmodels/..."}
  data/3dmodels/...            only the .glb each block uses
```

- The export builds a throwaway DB with `FileSyncService` (`scripts/export_static.py`), so no
  user data or password hash is ever published.
- In static mode the Login button is hidden; there is no login, registration, admin or sync.
- Query strings are ignored in static mode (the UI only fetches unfiltered lists).
- Pages limits: 25 MiB per file, 20 000 files. Run `make optimize-models` first so blocks
  ship `model.opt.glb` (~1 MB) instead of the raw `model.glb`.

## First time

1. Cloudflare account (free). `npx wrangler@4.85.0 login`.
2. `npx wrangler@4.85.0 pages project create pedra-demo --production-branch main`.

## Each deploy

```bash
make optimize-models
make demo-deploy            # PAGES_PROJECT=pedra-demo by default
```

The site is served at `https://pedra-demo.pages.dev`. Re-run `make demo-deploy` whenever
models, `problems.json` or the frontend change; it does not deploy on git push.

## Try it locally

```bash
make demo-build && python3 -m http.server 8788 -d frontend/dist
```

Before showing it publicly, check the tile licensing (#16).
