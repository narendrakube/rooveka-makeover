# ── Stage 1: build the React SPA ──────────────────────────────────────────────
FROM node:22-alpine AS webbuild
WORKDIR /src/frontend

COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci

COPY frontend/ ./
RUN npm run build            # → /src/frontend/dist

# ── Stage 2: FrankenPHP (PHP + Caddy) ────────────────────────────────────────
FROM dunglas/frankenphp:1-php8.4-alpine

# Extensions the app actually uses:
#   pdo_mysql  → TiDB connection
#   mbstring   → mb_substr() in product creation (needs oniguruma)
#   curl       → Vercel Blob REST calls (helpers/blob.php)
#   zip        → general upload handling
# NOTE: Alpine ≥3.19 renamed `onig-dev` → `oniguruma-dev`.
RUN apk add --no-cache oniguruma-dev curl-dev libzip-dev \
    && docker-php-ext-install -j"$(nproc)" pdo_mysql mbstring curl zip

# Production php.ini + upload limits (Vercel caps request bodies at 4.5 MB,
# so these only need to be permissive enough for local/container testing).
RUN cp "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini"
COPY docker/php.ini "$PHP_INI_DIR/conf.d/zz-rooveka.ini"

WORKDIR /app
COPY php-backend/ /app/backend/
COPY --from=webbuild /src/frontend/dist /app/public/
COPY Caddyfile /etc/caddy/Caddyfile

ENV PORT=80
EXPOSE 80
CMD ["frankenphp", "run", "--config", "/etc/caddy/Caddyfile"]
