#!/usr/bin/env bash
set -Eeuo pipefail

ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
CONFIG_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/shopy"
ENV_FILE="$CONFIG_DIR/backend.env"
FIRST_SETUP=0

for command_name in node npm psql pg_isready openssl sudo curl; do
  if ! command -v "$command_name" >/dev/null 2>&1; then
    echo "Required command not found: $command_name" >&2
    exit 1
  fi
done

if ! pg_isready -h 127.0.0.1 -p 5432 >/dev/null; then
  echo "PostgreSQL is not accepting connections on 127.0.0.1:5432." >&2
  echo "Start the WSL PostgreSQL service, then run this command again." >&2
  exit 1
fi

port_is_open() {
  (echo >"/dev/tcp/127.0.0.1/$1") >/dev/null 2>&1
}

API_PORT_OPEN=0
WEB_PORT_OPEN=0
port_is_open 8000 && API_PORT_OPEN=1
port_is_open 3000 && WEB_PORT_OPEN=1

if [[ "$API_PORT_OPEN" -eq 1 || "$WEB_PORT_OPEN" -eq 1 ]]; then
  echo "A SHOPY port is already in use:"
  [[ "$API_PORT_OPEN" -eq 1 ]] && echo "  API:  http://localhost:8000"
  [[ "$WEB_PORT_OPEN" -eq 1 ]] && echo "  Web:  http://localhost:3000"
  STOREFRONT_API_STATUS="$(
    curl --silent --show-error --max-time 3 -o /dev/null -w '%{http_code}' \
      'http://127.0.0.1:8000/api/search?q=shopy' 2>/dev/null || true
  )"
  if [[ "$API_PORT_OPEN" -eq 1 && "$WEB_PORT_OPEN" -eq 1 ]] \
    && curl --silent --fail --max-time 3 http://127.0.0.1:8000/api/v1/health >/dev/null \
    && curl --silent --fail --max-time 3 http://127.0.0.1:3000/ >/dev/null \
    && [[ "$STOREFRONT_API_STATUS" == "200" ]]; then
    echo "Both services are already responding. Reuse them instead of starting duplicates."
    exit 0
  fi
  echo "An old, unhealthy, or unrelated service is occupying a required port." >&2
  echo "Stop or inspect the existing listener(s), then rerun this script to start the updated app." >&2
  exit 1
fi

mkdir -p "$CONFIG_DIR"
chmod 700 "$CONFIG_DIR"

if [[ ! -f "$ENV_FILE" ]]; then
  FIRST_SETUP=1
  DB_PASSWORD="$(openssl rand -hex 24)"
  ADMIN_DEFAULT_PASSWORD="Shopy-$(openssl rand -hex 12)-A9"
  umask 077
  cat > "$ENV_FILE" <<EOF
NODE_ENV=development
HOST=0.0.0.0
PORT=8000
LAB_IP=127.0.0.1
DATABASE_URL=postgresql://shopy_user:${DB_PASSWORD}@127.0.0.1:5432/shopy_db
JWT_SECRET=$(openssl rand -hex 32)
JWT_EXPIRES_IN=24h
ENCRYPTION_KEY=$(openssl rand -hex 32)
ADMIN_EMAIL=hammadnawaz276@gmail.com
ADMIN_DEFAULT_PASSWORD=${ADMIN_DEFAULT_PASSWORD}
CORS_ORIGIN=http://localhost:3000,http://127.0.0.1:3000
EOF
  printf '%s\n' "$ADMIN_DEFAULT_PASSWORD" > "$CONFIG_DIR/admin-password"
  chmod 600 "$ENV_FILE" "$CONFIG_DIR/admin-password"
fi

set -a
# Values in this generated file are restricted to URL-safe random characters.
source "$ENV_FILE"
set +a

if [[ -z "${DB_PASSWORD:-}" && -n "${DATABASE_URL:-}" ]]; then
  DB_PASSWORD="${DATABASE_URL#*://shopy_user:}"
  DB_PASSWORD="${DB_PASSWORD%%@*}"
fi

if [[ "$FIRST_SETUP" -eq 1 ]]; then
  echo "Preparing the local PostgreSQL role and database (sudo may ask for your WSL password)..."
  sudo -A -v

  ROLE_EXISTS="$(sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname = 'shopy_user'")"
  if [[ "$ROLE_EXISTS" == "1" ]]; then
    sudo -u postgres psql -v ON_ERROR_STOP=1 -c "ALTER ROLE shopy_user WITH LOGIN PASSWORD '$DB_PASSWORD'" >/dev/null
  else
    sudo -u postgres psql -v ON_ERROR_STOP=1 -c "CREATE ROLE shopy_user WITH LOGIN PASSWORD '$DB_PASSWORD'" >/dev/null
  fi

  DATABASE_EXISTS="$(sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname = 'shopy_db'")"
  if [[ "$DATABASE_EXISTS" != "1" ]]; then
    sudo -u postgres createdb --owner=shopy_user shopy_db
  fi

  sudo -u postgres psql -v ON_ERROR_STOP=1 -d shopy_db \
    -c "GRANT ALL PRIVILEGES ON DATABASE shopy_db TO shopy_user" \
    -c "GRANT USAGE, CREATE ON SCHEMA public TO shopy_user" \
    -c "GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO shopy_user" \
    -c "GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO shopy_user" >/dev/null
elif ! PGPASSWORD="$DB_PASSWORD" psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -tAc "SELECT 1" >/dev/null; then
  echo "The saved PostgreSQL credentials cannot connect to shopy_db." >&2
  echo "Check the local database role/password before restarting SHOPY." >&2
  exit 1
fi

if [[ ! -d "$ROOT_DIR/Backend/node_modules/@esbuild/linux-x64" ]] \
  || [[ ! -d "$ROOT_DIR/Frontend/node_modules/@next/swc-linux-x64-gnu" ]]; then
  echo "Installing Linux dependencies for WSL..."
  npm --prefix "$ROOT_DIR/Backend" ci
  npm --prefix "$ROOT_DIR/Frontend" ci
fi

echo "Initializing the SHOPY schema and seed data..."
npm --prefix "$ROOT_DIR/Backend" run db:init
ADMIN_EXISTS="$(PGPASSWORD="$DB_PASSWORD" psql "$DATABASE_URL" -tAc \
  "SELECT 1 FROM users WHERE LOWER(email) = LOWER('hammadnawaz276@gmail.com')")"
if [[ "$ADMIN_EXISTS" == "1" ]]; then
  export SHOPY_ADMIN_EXISTED=1
else
  export SHOPY_ADMIN_EXISTED=0
fi
npm --prefix "$ROOT_DIR/Backend" run db:seed
npm --prefix "$ROOT_DIR/Backend" test

if [[ "$FIRST_SETUP" -eq 1 ]]; then
  echo "New admin password saved to: $CONFIG_DIR/admin-password"
  echo "If the admin account already existed, its password was preserved."
fi

(
  cd "$ROOT_DIR/Backend"
  npm run dev
) &
BACKEND_PID=$!

(
  cd "$ROOT_DIR/Frontend"
  NEXT_PUBLIC_API_URL="http://localhost:8000/api/v1" npm run dev -- --hostname 0.0.0.0
) &
FRONTEND_PID=$!

cleanup() {
  kill "$BACKEND_PID" "$FRONTEND_PID" 2>/dev/null || true
  wait "$BACKEND_PID" "$FRONTEND_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo "SHOPY is starting: http://localhost:3000 (web) and http://localhost:8000/api/v1/health (API)"
wait -n "$BACKEND_PID" "$FRONTEND_PID"
