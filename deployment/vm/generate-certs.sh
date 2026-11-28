#!/usr/bin/env bash
# ==============================================================================
# SHOPY - Self-Signed TLS Certificate Generator (ITU CN Lab Appendix B.3)
# Target: VM1 (<rollnoA>-web) & Docker VM (<rollnoA>-docker)
# ==============================================================================

set -euo pipefail

ROLLNO_A="${1:-05}" # Default fallback to 05 or user roll number
HOST_NAME="${2:-${ROLLNO_A}-web}"
LAB_IP="${3:-192.168.${ROLLNO_A}.10}"
CERT_DIR="/etc/ssl/lab"

echo "================================================================="
echo " Generating TLS Certificate for ${HOST_NAME} (${LAB_IP})"
echo "================================================================="

sudo mkdir -p "${CERT_DIR}"

sudo openssl req -x509 -newkey rsa:2048 -nodes -days 365 \
  -keyout "${CERT_DIR}/web.key" \
  -out "${CERT_DIR}/web.crt" \
  -subj "/CN=${HOST_NAME}" \
  -addext "subjectAltName=DNS:${HOST_NAME},IP:${LAB_IP}"

sudo chmod 600 "${CERT_DIR}/web.key"
sudo chmod 644 "${CERT_DIR}/web.crt"

echo ""
echo "=== Certificate Subject & Issuer ==="
openssl x509 -in "${CERT_DIR}/web.crt" -noout -subject -issuer -dates

echo ""
echo "=== Subject Alternative Names (SAN) ==="
openssl x509 -in "${CERT_DIR}/web.crt" -noout -ext subjectAltName

echo ""
echo "[✓] Certificate successfully installed in ${CERT_DIR}/web.crt"
