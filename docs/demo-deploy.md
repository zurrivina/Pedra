# Demo deploy (Cloudflare)

Free, zero-maintenance setup for demos (issue #40). State resets on every backend restart.

```
Cloudflare Pages  -- frontend (static build)
      | VITE_API_URL
Render (free)     -- backend container; downloads demo.duckdb at startup
      | MODELS_BASE_URL / DATABASE_SOURCE_URL
Cloudflare R2     -- demo.duckdb + model.opt.glb, public bucket
```

The demo DB has an **empty users table** (`app.cli sync` on a fresh file), so the public
bucket exposes no password hashes. Never upload `databases/main.duckdb`.

## 1. R2 bucket

1. Cloudflare dashboard -> R2 -> create bucket (e.g. `pedra-demo`).
2. Bucket -> Settings -> Public access -> enable the `r2.dev` URL
   (`https://pub-<id>.r2.dev`; rate-limited, fine for demos).
3. Bucket -> Settings -> CORS policy:
   ```json
   [{"AllowedOrigins": ["https://<project>.pages.dev"], "AllowedMethods": ["GET"], "AllowedHeaders": ["*"]}]
   ```
4. Locally: `make optimize-models`, `npx wrangler login`, then
   `R2_BUCKET=pedra-demo make demo-upload`. Re-run it whenever models or problems change.

Only blocks with a `model.opt.glb` show a 3D model in the demo.

## 2. Backend on Render

New -> Web Service -> this repo, runtime Docker, root directory `backend`, free plan. Env vars:

| Var | Value |
|---|---|
| `SECRET_KEY` | random (`python -c "import secrets; print(secrets.token_urlsafe(32))"`) |
| `CORS_ORIGINS` | `https://<project>.pages.dev` |
| `MODELS_BASE_URL` | `https://pub-<id>.r2.dev` |
| `DATABASE_SOURCE_URL` | `https://pub-<id>.r2.dev/demo.duckdb` |

Leave `DATABASE_URL` and `MODELS_DIR` unset. The free plan sleeps when idle (30-60 s cold
start); a free uptime monitor hitting `/api/v1/health` keeps it awake. There is no admin in
the demo: registering works, but data created there is lost on restart.

## 3. Frontend on Cloudflare Pages

Workers & Pages -> Create -> Pages -> connect this repo:

- Root directory `frontend`, build command `npm run build`, output `dist`.
- Env vars: `VITE_API_URL=https://<render-service>.onrender.com/api/v1`, `NODE_VERSION=20` (same as CI).

Pages redeploys on every push to `main`.

Before showing it publicly, check the tile licensing (#16).
