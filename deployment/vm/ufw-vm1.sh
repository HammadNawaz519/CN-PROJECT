#!/usr/bin/env bash
# ==============================================================================
# SHOPY - VM1 UFW Firewall Configuration (Part 4)
# Principle of Least Privilege: Default Deny Incoming, Default Allow Outgoing
# CRITICAL: Always add SSH allow rule BEFORE enabling UFW to prevent lockout!
# ==============================================================================

set -euo pipefail

ROLLNO_XX="${1:-05}" # Replace with Partner A roll number suffix
ADMIN_IP="192.168.${ROLLNO_XX}.1"

echo "================================================================="
echo " Configuring UFW Stateful Firewall on VM1 (<rollnoA>-web)"
echo " Admin IP: ${ADMIN_IP}"
echo "================================================================="

# 1. Reset / Base Policy
sudo ufw default deny incoming
sudo ufw default allow outgoing

# 2. SSH Administration (Admin Host IP only - Principle of Least Privilege)
sudo ufw allow from "${ADMIN_IP}" to any port 22 proto tcp

# 3. Web Traffic (Publicly accessible)
sudo ufw allow 443/tcp comment "HTTPS Frontend"
sudo ufw allow 80/tcp comment "HTTP to HTTPS redirect"

# 4. Enable UFW Firewall
sudo ufw --force enable

echo ""
echo "=== UFW Numbered Rules ==="
sudo ufw status numbered

echo ""
echo "=== UFW Verbose Status ==="
sudo ufw status verbose

echo ""
echo "[✓] VM1 Firewall configured successfully!"
