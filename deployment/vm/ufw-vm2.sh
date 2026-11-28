#!/usr/bin/env bash
# ==============================================================================
# SHOPY - VM2 UFW Firewall Configuration (Part 4)
# Principle of Least Privilege: Default Deny Incoming, Default Allow Outgoing
# VM2 hosts Standalone API (Port 8000) and PostgreSQL (Port 5432 on 127.0.0.1)
# ==============================================================================

set -euo pipefail

ROLLNO_XX="${1:-05}" # Replace with Partner A roll number suffix
ADMIN_IP="192.168.${ROLLNO_XX}.1"
VM1_IP="192.168.${ROLLNO_XX}.10"

echo "================================================================="
echo " Configuring UFW Stateful Firewall on VM2 (<rollnoA>-api)"
echo " Admin IP: ${ADMIN_IP} | VM1 Frontend IP: ${VM1_IP}"
echo "================================================================="

# 1. Reset / Base Policy
sudo ufw default deny incoming
sudo ufw default allow outgoing

# 2. SSH Administration (Admin Host IP only - Principle of Least Privilege)
sudo ufw allow from "${ADMIN_IP}" to any port 22 proto tcp

# 3. API Access: Allowed EXCLUSIVELY from VM1's private IP
sudo ufw allow from "${VM1_IP}" to any port 8000 proto tcp comment "API access from Nginx on VM1"

# 4. Database Security Note:
# PostgreSQL (port 5432) binds strictly to 127.0.0.1 (localhost).
# NO UFW rule is created for port 5432, maintaining Defense-in-Depth.

# 5. Enable UFW Firewall
sudo ufw --force enable

echo ""
echo "=== UFW Numbered Rules ==="
sudo ufw status numbered

echo ""
echo "=== UFW Verbose Status ==="
sudo ufw status verbose

echo ""
echo "[✓] VM2 Firewall configured successfully!"
