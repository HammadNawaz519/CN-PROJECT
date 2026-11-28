#!/bin/bash
set -e

echo "=== Initializing SHOPY PostgreSQL Database Schema & Seed Data ==="
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -f /docker-entrypoint-initdb.d/01_schema.sql
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -f /docker-entrypoint-initdb.d/02_seed.sql
echo "=== Database Initialization Completed! ==="
