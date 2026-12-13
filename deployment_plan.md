# Deployment Plan — Vercel

> Status: **Phases 0–4, 6, 7 implemented and verified**; Phases 3 & 5 need a Vercel account (see §15).
> Created: 2026-12-13 · Last updated: 2026-12-13

## Decisions locked in

| | |
|---|---|
| Plan | **Hobby (free)** |
| PHP runtime | **Docker + FrankenPHP** (Vercel Container runtime) |
| Uploads | **Vercel Blob** |

---

## 1. Key facts that shaped the plan

| Fact | Source | Consequence |
|---|---|---|
| Vercel has **no official PHP runtime** — official list is Node, Bun, Python, Rust, Go, Ruby, Wasm, Edge, Container. `@vercel/php` does not exist on npm (404). | [Runtimes](https://vercel.com/docs/functions/runtimes), npm registry | PHP must run in a **container** |
| Container runtime: **Beta on all plans**, root `Dockerfile`, listens on `$PORT` (default 80), **1 container = 1 function**. | [Container Runtime](https://vercel.com/docs/functions/runtimes/container) | Sidesteps Hobby's **12-functions-per-deployment** cap (this app has 22 endpoints) |
| Official Vercel KB guide exists for exactly this pattern: *Deploy PHP on Vercel with Docker* using FrankenPHP (PHP + Caddy). | [KB guide](https://vercel.com/kb/guide/deploy-php-on-vercel-with-docker) | We follow the sanctioned pattern |
| Vercel region **`sin1` = `ap-southeast-1` (Singapore)**. | [Regions](https://vercel.com/docs/regions) | **Exact same region as the TiDB Cloud gateway** — near-zero DB latency |
| Hobby limits: **300s** max duration, **4.5 MB** request/response body, 2 GB memory, single region. | [Function limits](https://vercel.com/docs/functions/limitations) | Caps batch sizes and upload sizes (see §7) |
| Vercel Blob ships **JS/Python SDKs only**; the underlying REST API is `https://vercel.com/api/blob` with `x-api-version: 13`. | [Vercel Blob](https://vercel.com/docs/vercel-blob) + `@vercel/blob` source | PHP must call the REST API directly — **spike first** |
| Container filesystem is **read-only**, writable `/tmp` only. | Runtimes docs | `move_uploaded_file()` will not persist → Blob |
| Community `vercel-php@0.9.0` runtime exists (PHP 8.5, `pdo_mysql`/`openssl`/`fileinfo`/`mbstring` included) but is a one-maintainer package. | npm `vercel-php` | Rejected in favour of the official Docker path; kept as a fallback |

---

## 2. Target architecture

```
                    Vercel (region sin1 = ap-southeast-1)
┌──────────────────────────────────────────────────────────────┐
│  ONE container (1 Vercel Function)                           │
│                                                              │
│  Caddy  ── :{$PORT:80}                                       │
│    ├─ /api/*      → php_server  → php-backend/api/*.php      │
│    ├─ /uploads/*  → file_server (legacy, until cutover)      │
│    └─ /*          → /app/public (built React SPA,            │
│                     try_files → index.html fallback)         │
│                                                              │
│  config/, helpers/, scripts/  → OUTSIDE the docroot          │
│                                  (never web-reachable)       │
└───────────────┬──────────────────────────┬───────────────────┘
                │ TLS (sin1 ↔ same region) │ HTTPS
                ▼                          ▼
      TiDB Cloud Serverless          Vercel Blob (public store)
      gateway01.ap-southeast-1       *.public.blob.vercel-storage.com
      port 4000                      (CDN-cached, images)
```

Multi-stage build: Node builds `frontend/` → FrankenPHP image serves both the static SPA and the PHP API.

---

## 3. What does **not** change

- API paths and JSON contracts (`/api/products.php`, `/api/auth/login.php`, …)
- DB schema
- Auth contract (token = user id string)
- `frontend/src/lib/api.ts` — `API_BASE` stays `''` (same-origin), so **no frontend change is required**
- The TiDB TLS CA-bundle fix already applied in `php-backend/config/db.php`
- Local dev flow: `php -S localhost:8000 -t php-backend` + `npm run dev`

---

## 4. Phase 0 — Repo hygiene (prerequisite)

- [x] **Add `.gitignore`** — the repo currently has **none**. Cover: `.env`, `.vercel/`, `node_modules/`, `dist/`.
- [x] **Add `.env.example`** documenting every variable (see §5).
- [x] **Add `.dockerignore`** — critical: `frontend/` is **161 MB**, almost entirely `node_modules`. Also exclude `.git`, `samples-pics/` (2.5 MB), `design-system/`, `tests/`.

## 5. Phase 1 — Configuration & secrets out of source

| File | Change |
|---|---|
| `php-backend/config/db.php` (lines 21–25) | Replace hardcoded host/user/password with `getenv('DB_HOST')` etc. **Keep** the TLS CA-bundle logic. Add a tiny `.env` loader (only if the file exists) so local `php -S` keeps working — `php -S` does **not** auto-load `.env` (setup steps in §12.1). |
| `php-backend/migrate.php` (lines 7–12) | Has its **own divergent hardcoded DSN** (`localhost` / `rooveka_admin`) — switch to the shared config. |
| `php-backend/api/products.php:49,54`<br>`php-backend/api/admin/products/update.php:134` | `'http://localhost:8000/' . $path` → new `resolveImageUrl()`: return as-is when the value already matches `https?://`, otherwise prefix `IMAGE_BASE_URL`. |
| `php-backend/helpers/auth.php:101`, `php-backend/api/customer/redeem.php:31` | `$_SERVER['REMOTE_ADDR']` → prefer `x-forwarded-for` (Vercel sets it; `REMOTE_ADDR` is the edge IP). |

**Vercel environment variables:**
`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `BLOB_READ_WRITE_TOKEN`, `IMAGE_BASE_URL`, `APP_ENV`

> ⚠️ The TiDB **root** password is committed in git. Move it to env **and** rotate it / create a least-privilege DB user.

## 6. Phase 2 — Get dangerous scripts out of the web root

Ten scripts have **no CLI guard**, look exactly like API endpoints, and would be reachable over HTTP:

| Script | Risk if exposed |
|---|---|
| `tmp_list_admins.php` | Dumps admin id/name/email — **no auth at all** |
| `migrate_coupons_v2.php` | **Drops columns** on `coupons_pool` |
| `migrate.php`, `migrate_rewards.php`, `migrate_coupons.php`, `migrate_coupons_pool.php`, `migrate_inventory.php`, `migrate_orders.php`, `migrate_price_history.php` | Schema mutation / credential seeding (`migrate_rewards.php` seeds `admin123`) |
| `seed_gift_rewards.php` | Data seeding |

- [x] Move all of them to `php-backend/scripts/` (CLI-only) and update doc references (`API_INTEGRATION_MAP.md`, `tests/*.ps1`).
- [x] Add a `if (PHP_SAPI !== 'cli') { http_response_code(403); exit; }` guard to each as defense in depth.
- [x] Keep `reset_admin_password.php` (already guarded) alongside them.

## 7. Phase 3 — Uploads → Vercel Blob

### Step 1 — Spike (do this first, ~15 min, throwaway script)

Prove the REST contract before writing production code:

```
POST https://vercel.com/api/blob/?pathname=products/prod_x.jpg
Authorization: Bearer $BLOB_READ_WRITE_TOKEN
x-api-version: 13
x-vercel-blob-store-id: <parsed from token>
x-vercel-blob-access: public
x-content-type: image/jpeg
x-add-random-suffix: 1
<raw image bytes as body>
```

A **public** store returns a permanent `*.public.blob.vercel-storage.com` URL, CDN-cached up to 1 month.

> If the spike fails → fall back to Cloudinary / S3-compatible storage. **The rest of the plan is unchanged.**

### Step 2 — Implementation (dual-mode storage)

`helpers/blob.php` picks the backend from the environment, so **local dev needs no token and no network round-trip**:

```php
// SKETCH ONLY — not applied
function blobPut(string $pathname, string $bytes, string $contentType): string {
    if (getenv('BLOB_READ_WRITE_TOKEN')) {
        // → Vercel Blob REST, returns https://….public.blob.vercel-storage.com/…
    }
    // local fallback: write to php-backend/uploads/products/ and return a relative path
}
```

- [x] New `php-backend/helpers/blob.php`: `imageStorePut()`, `imageStoreDelete()`, plus `blobEnabled()`/`blobApi()` (the env switch above — option A, see §12.3). *Implemented with these names instead of the sketched `blobPut()`/`blobDelete()`/`blobUrl()`, because the same two functions serve both Blob and local-disk storage.*
- [x] `php-backend/api/admin/products/create.php` (~lines 95–101, 190–193): replaced `move_uploaded_file()` + compensating `unlink()` with `imageStorePut()`/`imageStoreDelete()`; stores the **absolute Blob URL** in `product_images.image_path` when Blob is enabled (local fallback keeps storing a relative path, resolved by `resolveImageUrl()` from §5).
- [x] `php-backend/api/admin/products/update.php` (~lines 65, 87–94, 124–128, 157–160): same, plus `imageStoreDelete()` when an image is removed.
- [ ] One-off migration script: upload the 3 committed files in `php-backend/uploads/products/` and rewrite their `product_images.image_path` rows to the Blob URLs.
- [ ] After cutover, drop `uploads/` from the Docker image (`.dockerignore`).

## 8. Phase 4 — `Dockerfile` + `Caddyfile` (repo root)

```dockerfile
# SKETCH ONLY — not applied
FROM node:22 AS webbuild
WORKDIR /src/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build                     # → /src/frontend/dist

FROM dunglas/frankenphp:1-php8.4-alpine
RUN docker-php-ext-install pdo_mysql  # + confirm openssl / fileinfo / mbstring are present
COPY php-backend/ /app/backend/
COPY --from=webbuild /src/frontend/dist /app/public/
COPY Caddyfile /etc/caddy/Caddyfile
ENV PORT=80
CMD ["frankenphp","run","--config","/etc/caddy/Caddyfile"]
```

```caddyfile
# SKETCH ONLY — not applied
:{$PORT:80} {
    encode zstd gzip

    handle /api/*     { root * /app/backend; php_server }
    handle /uploads/* { root * /app/backend; file_server }   # legacy paths, until Phase 3 cutover
    handle            { root * /app/public; try_files {path} /index.html; file_server }
}
```

Why this shape:

- `/api/*.php` keeps its **exact current URL**, so the frontend needs no change.
- `config/`, `helpers/`, and `scripts/` sit **outside the Caddy docroot** → never web-reachable, eliminating the source-leak hazard that a flat `outputDirectory` would create with serverless PHP.
- The multi-stage build means **one container serves both** the React SPA and the PHP API — no `vercel.json` rewrites, no second project.

## 9. Phase 5 — Vercel project config

```jsonc
// vercel.json — SKETCH ONLY
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "regions": ["sin1"]          // matches TiDB ap-southeast-1
}
```

- [ ] `vercel project update --framework container --yes` (a root `Dockerfile` usually auto-selects the Container preset).
- [ ] Set the environment variables from §5 for Production + Preview.
- [ ] Choose a deploy path:
  - **Git integration** — Vercel builds the image remotely (recommended; no local Docker needed), or
  - **`vercel deploy`** — requires the local Docker daemon, which is installed but **currently stopped**.

## 10. Phase 6 — Hobby-limit hardening

| Limit | Risk in this codebase | Mitigation |
|---|---|---|
| **300s** max duration | `api/admin/codes/generate.php` inserts up to **10,000 rows** in one request; `api/admin_rewards.php` up to 500 | Lower the cap (e.g. 500 / 1,000) or chunk the work |
| **4.5 MB** request body | `api/admin/products/create.php` accepts multiple multipart images | Cap image count + per-file size; downscale client-side. True fix = browser-direct Blob upload with signed client tokens (later phase). |
| **12-function** cap (Hobby) | 22 API endpoints | ✅ N/A — single container = 1 function |
| Cold start | Container boot + TiDB TLS handshake per cold instance | Acceptable; `api/health.php` already exists for smoke tests |

## 11. Phase 7 — Verification

1. **Local:** start Docker → `docker build` → hit `/`, `/api/health.php`, `/api/products.php`, an SPA route, and confirm **404/SPA fallback for `/config/db.php` and `/scripts/*`**.
2. **Preview deploy** (`vercel deploy`), then a security sweep — curl `/config/db.php`, `/helpers/auth.php`, `/scripts/migrate_rewards.php` and confirm **none return PHP source**.
3. **Integration suite:** `tests/integration-api.ps1` hardcodes `$Base = 'http://localhost:8000'` (line 3) — parameterize it and run against the preview URL.
   ⚠️ It also logs in with `admin123` (line 51), which is **no longer the valid password**.
4. **Frontend:** login flow, product grid images rendering from `*.blob.vercel-storage.com`, admin image add/remove.

---

## 12. Local development after the change

**Day-to-day flow is unchanged** — API paths don't move, so the Vite proxy and the frontend stay exactly as they are:

```powershell
C:\xampp\php\php.exe -S localhost:8000 -t php-backend   # API
cd frontend; npm run dev                                 # http://localhost:5173
```

- `VITE_API_BASE_URL` stays empty → `API_BASE = ''` → same-origin relative calls, same as today.
- `tests/integration-api.ps1` still targets `http://localhost:8000`.
- DB schema, auth contract, JSON responses — all unchanged.

### 12.1 One-time local setup

```powershell
copy .env.example .env
```

```ini
# .env  (gitignored — local values)
DB_HOST=gateway01.ap-southeast-1.prod.aws.tidbcloud.com
DB_PORT=4000
DB_NAME=rooveka_db
DB_USER=<user>
DB_PASSWORD=<password>
IMAGE_BASE_URL=http://localhost:8000
APP_ENV=local
# BLOB_READ_WRITE_TOKEN=   ← leave empty locally (see §12.3)
```

`config/db.php` gets a tiny `.env` loader, because **`php -S` does not auto-load `.env`** the way most frameworks do. If the file is missing, the connection fails fast with the existing `Database connection failed` JSON — obvious, not silent.

### 12.2 Updated command paths after Phase 2

| Before | After |
|---|---|
| `php php-backend/migrate_rewards.php` | `php php-backend/scripts/migrate_rewards.php` |
| `php php-backend/reset_admin_password.php` | `php php-backend/scripts/reset_admin_password.php` |
| `php php-backend/migrate.php` | `php php-backend/scripts/migrate.php` |

Doc references in `API_INTEGRATION_MAP.md` and the `tests/*.ps1` headers get updated alongside.

### 12.3 Phase 3 dual-mode storage (option A)

| `BLOB_READ_WRITE_TOKEN` | Uploads go to | `image_path` stored as | Resolved by |
|---|---|---|---|
| **empty** (local) | `php-backend/uploads/products/` | relative path | `resolveImageUrl()` → `IMAGE_BASE_URL` |
| **set** (Vercel) | Vercel Blob | absolute `*.public.blob.vercel-storage.com` URL | returned as-is |

Result: local product creation needs **no token, no network round-trip, behaves exactly as today**; Vercel uses Blob; and if the token is ever missing in production the code degrades to the local branch and logs an error rather than 500-ing.

> Keep `uploads/` in the repo until the Blob cutover is verified — `.dockerignore` keeps it out of the **image** only.

### 12.4 Optional: testing the container locally

Only needed for Phase 4/7 verification, **not** for day-to-day dev:

```powershell
docker build -t rooveka .
docker run -p 8080:80 -e DB_HOST=… -e DB_PASSWORD=… rooveka
```

Requires the Docker Desktop daemon (installed, **currently stopped**).

### 12.5 What breaks if setup is skipped

| Skipped | Symptom |
|---|---|
| `.env` | `Database connection failed` on every request (fail-fast) |
| `IMAGE_BASE_URL` | Product images render as broken/relative URLs |
| Phase 2 path updates | Migration commands fail with "file not found" (docs, not code) |
| Docker daemon | `vercel deploy` CLI and local container tests fail; Git-integration deploys still work |

---

## 13. Risks & open questions

1. **Blob REST API is undocumented** → Phase 3 spike de-risks it before any production code is written.
2. **`regions` support with the Container runtime** → confirm on the first deploy.
3. **`getallheaders()`** availability under FrankenPHP → add a ~5-line `$_SERVER['HTTP_*']` polyfill in `helpers/auth.php`.
4. **Container-served assets bypass Vercel's static CDN** (Caddy serves them) → marginally slower than native static hosting; acceptable for this app.
5. **Pre-existing security issue, unrelated to deployment:** the auth token is the raw numeric user id with no expiry or signature (`api/auth/login.php:44`). Worth fixing while in here.
6. **Docker daemon** must be running for CLI-based deploys (installed, currently stopped) — or use the Git integration instead.

## 14. Suggested sequencing

```
Phase 0 → 1 → 2        (safe, no deploy required — local keeps working, see §12)
Phase 3 spike           (15 min — decides the uploads path)
Phase 4 → 5 → 6 → 7
```

---

## 15. Implementation status (2026-12-13)

| Phase | State | Notes |
|---|---|---|
| 0 — Repo hygiene | ✅ done | `.gitignore`, `.env.example`, `.dockerignore` created. |
| 1 — Config & secrets | ✅ done | `config/db.php` reads `.env` via `env()`; hardcoded TiDB creds removed from source; `resolveImageUrl()`, `clientIp()`, `getallheaders()` polyfill added to `helpers/auth.php`; `localhost:8000` hardcodes replaced in `products.php`, `admin/products/update.php`, `customer/redeem.php`. Local `.env` created (gitignored) — **local dev verified working**. |
| 2 — CLI scripts | ✅ done | 11 scripts moved to `php-backend/scripts/`, require paths fixed, `PHP_SAPI !== 'cli'` guards added, `migrate.php` now uses shared config instead of its own hardcoded DSN. |
| 3 — Blob storage | 🟡 code done, spike pending | `helpers/blob.php` written and wired into `products/create.php` + `products/update.php` (dual-mode). **Needs a real `BLOB_READ_WRITE_TOKEN`** to run the spike and migrate the 3 existing `uploads/products/*` files + DB rows. |
| 4 — Container | ✅ done | `Dockerfile`, `Caddyfile`, `docker/php.ini`. **Verified:** `docker build -t rooveka:local .` succeeds (208 MB); container smoke test — `/api/health.php`, `/api/products.php`, `/api/settings.php` → 200 (PHP + TiDB TLS works from inside the container), SPA + client-side route fallback → index.html, `/config/db.php`, `/helpers/auth.php`, `/scripts/*.php` → **404** (no source leak), product image → 200. Full suite against the container: **44/44 passing**. |
| 5 — Vercel project | ⬜ not started | Needs `vercel login`, `--framework container`, env vars (`DB_*`, `IMAGE_BASE_URL`, `BLOB_READ_WRITE_TOKEN`, `APP_ENV`), first preview deploy + security sweep. `vercel.json` created (region `sin1`). |
| 6 — Hobby limits | ✅ done | `MAX_CODES_PER_BATCH` (1000), `MAX_IMAGES_PER_REQUEST` (5), `MAX_IMAGE_BYTES` (2 MB) env-tunable; documented in `.env.example`. |
| 7 — Local test matrix | ✅ done | `tests/integration-api.ps1` + `admin-api-tests.ps1` accept `-Base` / `ROOVEKA_API_BASE`. **44/44 assertions pass** against the local server. |
| Docs | ✅ done | `API_INTEGRATION_MAP.md` updated (base URL wording, F3 row, test-suite section). |

**Verification so far:** all 36 PHP files lint clean; local API (`/api/health.php`, `/api/products.php`, `/api/settings.php`) returns 200; image URLs resolve correctly; integration suite **44/44 passing locally and against the Docker container**; `docker build` verified; container security sweep clean (config/helpers/scripts → 404); frontend production build (`tsc -b && vite build`) verified.

**Also done:**
- `php-backend/config/ca-bundle.pem` committed (it is a public CA bundle, not a secret) — DB TLS verification no longer silently degrades.
- Admin password reset via `scripts/reset_admin_password.php` and verified with a real `/api/auth/login.php` → 200.
- Everything committed on branch `vercel-changes` (`757ff43`), working tree clean.

**Remaining (needs a Vercel account):**
1. Phase 3 spike → get a `BLOB_READ_WRITE_TOKEN`, run one upload/delete round-trip, then migrate the 3 existing `uploads/products/*` files + DB rows to Blob.
2. Phase 5 → `vercel login`, `vercel project update --framework container --yes`, set env vars (`DB_*`, `IMAGE_BASE_URL`, `BLOB_READ_WRITE_TOKEN`, `APP_ENV`, `MAX_*`), first preview deploy, then re-run `tests/integration-api.ps1 -Base https://<deployment>.vercel.app` and repeat the security sweep on the public URL.
