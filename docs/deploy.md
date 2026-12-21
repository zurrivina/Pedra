# Deploy runbook

Production stack: `docker-compose.prod.yml` = Caddy (TLS, Vite bundle, GLBs, `/api` proxy) in front of one uvicorn worker. All commands run from the repo root on the server. `DC` below means `docker compose -f docker-compose.prod.yml`.

## 1. Server prerequisites

- Linux host with Docker Engine and the Compose plugin, `git`, and Node 20 (only for `make optimize-models`, it runs gltf-transform via `npx`).
- DNS: an A/AAAA record for your domain pointing at the host.
- Open ports 80, 443/tcp and 443/udp (Let's Encrypt challenge and HTTP/3).
- Disk and bandwidth for the models (an unoptimized block GLB is ~15 MB; `model.opt.glb` ~1 MB).

## 2. Configure `.env`

```bash
git clone https://github.com/zurrivina/Pedra.git && cd Pedra
cp .env.example .env
python3 -c "import secrets; print(secrets.token_urlsafe(32))"   # paste as SECRET_KEY
```

Edit `.env` (never commit it):

| Variable | Value |
|----------|-------|
| `SECRET_KEY` | JWT signing key. Required: compose refuses to start when empty. Changing it logs everyone out. |
| `DOMAIN` | Public host name, e.g. `pedra.example.com`. Caddy gets a Let's Encrypt certificate for it. `localhost` uses Caddy's local CA (local trial). |
| `CORS_ORIGINS` | Not read by `docker-compose.prod.yml`: the frontend and `/api` share one origin through Caddy. Only the dev compose uses it. |

## 3. Start

```bash
docker compose -f docker-compose.prod.yml up --build -d
docker compose -f docker-compose.prod.yml ps          # backend must become "healthy"; caddy starts after it
curl -fsS https://$DOMAIN/api/v1/health               # {"status":"ok"}  (503 {"status":"db_unavailable"} if the DB is unreachable)
```

The database is created at `./databases/main.duckdb` on first start (bind mount).

## 4. First admin

Registration is open and only admins can write. Register a user in the web UI (login panel -> register; password 8+ chars), then promote it:

```bash
docker compose -f docker-compose.prod.yml exec backend python -m app.cli make-admin <username>
```

Log out and in again; the admin top bar appears.

## 5. Load the 3D models and sync

Layout: `3dmodels/{school}/{sector}/{block}/{model.glb, problems.json, metadata.json}`. The directory is bind-mounted into both containers, so copy files to the host:

```bash
rsync -av --progress 3dmodels/ user@host:/path/to/Pedra/3dmodels/
```

Optimize (writes `model.opt.glb` next to each `model.glb`; the backend serves it when present). Budget via `MODEL_MAX_TRIANGLES` (default 100000) and `MODEL_TEXTURE_SIZE` (default 1024):

```bash
make optimize-models
```

Then run the sync, either with the admin bar's sync button or with the API:

```bash
TOKEN=$(curl -fsS -d "username=<user>&password=<pass>" https://$DOMAIN/api/v1/auth/token | python3 -c "import sys,json; print(json.load(sys.stdin)['access_token'])")
curl -fsS -X POST -H "Authorization: Bearer $TOKEN" https://$DOMAIN/api/v1/sync/import
```

Sync makes the files the source of truth: it adds and refreshes schools/sectors/blocks/routes and deletes rows whose directory is gone (a rename is delete + create). If `3dmodels/` is missing or has no blocks it aborts with 400 and deletes nothing. Run it again after every change under `3dmodels/`.

Failed logins are limited to 10 per minute per IP (429 afterwards); the limit lives in memory and resets on restart.

## 6. Backups and restore

Backups are consistent DB copies named `main-<YYYYmmdd-HHMMSS>.duckdb`.

While the app runs (admin token as above):

```bash
curl -fsS -X POST -H "Authorization: Bearer $TOKEN" https://$DOMAIN/api/v1/admin/backup   # {"path": "/app/backups/main-....duckdb"}
docker compose -f docker-compose.prod.yml cp backend:/app/backups ./backups
```

`/app/backups` (or `BACKUP_DIR`) is inside the container and is not a volume: copy backups off the host (`scp`/`rsync`), and do it before recreating the container. Take one before every update and before any schema change.

Restore:

```bash
docker compose -f docker-compose.prod.yml stop backend
cp backups/main-<timestamp>.duckdb databases/main.duckdb
rm -f databases/main.duckdb.wal
docker compose -f docker-compose.prod.yml start backend
```

Never delete `databases/main.duckdb` to change a schema: users are not rebuildable.

## 7. Update

```bash
# back up first (section 6)
git pull
docker compose -f docker-compose.prod.yml up --build -d
docker compose -f docker-compose.prod.yml ps
curl -fsS https://$DOMAIN/api/v1/health
```

Rebuilding the Caddy image rebuilds the Vite bundle. The `caddy_data` volume keeps the certificates between rebuilds.

## 8. Logs

```bash
docker compose -f docker-compose.prod.yml logs -f backend
docker compose -f docker-compose.prod.yml logs -f caddy
```

Set up an external uptime check on `https://<DOMAIN>/api/v1/health` (503 means the DB is unreachable).

## 9. Rollback

```bash
git log --oneline            # find the last good commit
git checkout <good-commit>
docker compose -f docker-compose.prod.yml up --build -d
```

Code only: if the bad release changed data, also restore the pre-update backup (section 6) with the backend stopped. Return to the branch later with `git checkout main`.
