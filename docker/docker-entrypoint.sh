#!/bin/sh
set -e

export NPM_CONFIG_UPDATE_NOTIFIER=false
export NPM_CONFIG_FUND=false

echo "[BloumeID] Starting container entrypoint..."

# 0. Ensure GeoLite2 data directories exist and are writable by nextjs (even on Coolify host mounts)
mkdir -p /app/data/geoip /app/apps/web/data/geoip
chown -R nextjs:nodejs /app/data /app/apps/web/data 2>/dev/null || true

# 1. Wait for PostgreSQL availability when DATABASE_URL is configured
if [ -n "$DATABASE_URL" ]; then
  CLEAN_DB_URL=$(printf '%s' "$DATABASE_URL" | sed -E 's/([?&])schema=[^&]*(&|$)/\1/; s/[?&]$//')
  echo "[BloumeID] Waiting for PostgreSQL database..."
  MAX_RETRIES=30
  COUNT=0
  until pg_isready -d "$CLEAN_DB_URL" >/dev/null 2>&1 || [ $COUNT -eq $MAX_RETRIES ]; do
    COUNT=$((COUNT + 1))
    echo "[BloumeID] Database not ready yet ($COUNT/$MAX_RETRIES), waiting 2s..."
    sleep 2
  done

  # 2. Run versioned Prisma migrations (never prisma db push in production)
  echo "[BloumeID] Applying versioned Prisma migrations (prisma migrate deploy)..."
  PRISMA_SCHEMA="/app/apps/web/prisma/schema.prisma"
  if [ -x "/app/node_modules/.bin/prisma" ]; then
    /app/node_modules/.bin/prisma migrate deploy --schema="$PRISMA_SCHEMA" || echo "[BloumeID] Warning: prisma migrate deploy skipped or handled externally"
  elif [ -x "/app/apps/web/node_modules/.bin/prisma" ]; then
    /app/apps/web/node_modules/.bin/prisma migrate deploy --schema="$PRISMA_SCHEMA" || echo "[BloumeID] Warning: prisma migrate deploy skipped or handled externally"
  else
    npm_config_update_notifier=false npm_config_fund=false npx --yes prisma@6.19.3 migrate deploy --schema="$PRISMA_SCHEMA" || echo "[BloumeID] Warning: prisma migrate deploy skipped or handled externally"
  fi
fi

# 3. Trigger non-blocking background threat feed synchronization once server is up
(
  sleep 5
  if [ -n "$ADMIN_MASTER_KEY" ]; then
    CLEAN_MASTER_KEY=$(printf '%s' "$ADMIN_MASTER_KEY" | tr -d '\r\n' | sed 's/\\/\\\\/g; s/"/\\"/g')
    printf 'header = "X-Admin-Master-Key: %s"\n' "$CLEAN_MASTER_KEY" | curl -fsS -K - -X POST "http://127.0.0.1:${PORT:-3000}/api/admin/settings" \
      -H "Content-Type: application/json" \
      -d '{"action":"sync_feeds"}' >/dev/null 2>&1 || true
  fi
) &

# 4. Exec Next.js standalone server as PID 1 (drop privileges to nextjs via su-exec when running as root)
echo "[BloumeID] Launching Next.js standalone server on ${HOSTNAME:-0.0.0.0}:${PORT:-3000}..."
SERVER_ENTRY="/app/server.js"
if [ -f "/app/apps/web/server.js" ]; then
  SERVER_ENTRY="/app/apps/web/server.js"
fi
if [ "$(id -u)" = "0" ] && command -v su-exec >/dev/null 2>&1; then
  exec su-exec nextjs node "$SERVER_ENTRY"
else
  exec node "$SERVER_ENTRY"
fi
