#!/usr/bin/env bash
# ==============================================================================
# SHOPY - Automated Setup Script for VM2 (<rollnoA>-api)
# Installs Node.js, PostgreSQL, dedicated database user, systemd service & UFW
# ==============================================================================

set -euo pipefail

ROLLNO_A="${1:-05}" # Provide Partner A roll number (e.g. 05 or 105)
VM2_HOSTNAME="${ROLLNO_A}-api"
VM2_IP="192.168.${ROLLNO_A}.20"
DB_NAME="shopy_db"
DB_USER="shopy_user"
DB_PASS="ShopyLab2026!Secure"

echo "=== Setting VM2 Hostname ==="
sudo hostnamectl set-hostname "${VM2_HOSTNAME}"

echo "=== Installing PostgreSQL & Node.js 20 LTS ==="
sudo apt-get update
sudo apt-get install -y postgresql postgresql-contrib curl git

# Install Node.js 20 LTS if node is not found
if ! command -v node &> /dev/null; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi

echo "=== Configuring PostgreSQL Security (127.0.0.1 binding only) ==="
# Ensure PostgreSQL listens only on 127.0.0.1
PG_CONF=$(sudo find /etc/postgresql -name postgresql.conf | head -n 1)
sudo sed -i "s/^#listen_addresses = .*/listen_addresses = '127.0.0.1'/" "$PG_CONF"
sudo sed -i "s/^listen_addresses = .*/listen_addresses = '127.0.0.1'/" "$PG_CONF"
sudo systemctl restart postgresql

echo "=== Creating Dedicated Database User and Database ==="
sudo -u postgres psql <<EOF
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '${DB_USER}') THEN
    CREATE ROLE ${DB_USER} WITH LOGIN PASSWORD '${DB_PASS}';
  ELSE
    ALTER ROLE ${DB_USER} WITH PASSWORD '${DB_PASS}';
  END IF;
END
\$\$;

SELECT 'CREATE DATABASE ${DB_NAME} OWNER ${DB_USER}'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = '${DB_NAME}')\gexec

GRANT ALL PRIVILEGES ON DATABASE ${DB_NAME} TO ${DB_USER};
EOF

echo "=== Deploying Backend Application Code ==="
sudo mkdir -p /opt/shopy/Backend
sudo chown -R "$USER":"$USER" /opt/shopy

# Copy Backend files to /opt/shopy/Backend
cp -r "$(dirname "$0")/../../Backend"/* /opt/shopy/Backend/

cd /opt/shopy/Backend
npm install --production=false
npm run build

# Configure .env file
cat <<EOF > /opt/shopy/Backend/.env
PORT=8000
HOST=${VM2_IP}
LAB_IP=${VM2_IP}
NODE_ENV=production
DATABASE_URL=postgresql://${DB_USER}:${DB_PASS}@127.0.0.1:5432/${DB_NAME}
JWT_SECRET=shopy_super_secret_jwt_key_cn_lab_2026_itu_must_be_min_32_chars
ENCRYPTION_KEY=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef
EOF

echo "=== Initializing and Seeding Database ==="
npx tsx src/db/init.ts
npx tsx src/db/seed.ts

echo "=== Installing systemd Backend Service ==="
sudo cp /opt/shopy/Backend/shopy-backend.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable shopy-backend
sudo systemctl restart shopy-backend

echo "=== Applying VM2 UFW Firewall Rules ==="
bash "$(dirname "$0")/ufw-vm2.sh" "${ROLLNO_A}"

echo "================================================================="
echo " VM2 Setup Completed Successfully!"
echo " Backend Status: sudo systemctl status shopy-backend"
echo " Listening Sockets: sudo ss -tulnp | grep -E '8000|5432'"
echo "================================================================="
