#!/usr/bin/env bash
# ==============================================================================
# SHOPY - Automated Setup Script for VM1 (<rollnoA>-web)
# Installs and configures Nginx, TLS Certificate, Static Web Root, Hosts & UFW
# ==============================================================================

set -euo pipefail

ROLLNO_A="${1:-05}" # Provide Partner A roll number (e.g. 05 or 105)
VM1_HOSTNAME="${ROLLNO_A}-web"
VM1_IP="192.168.${ROLLNO_A}.10"
VM2_IP="192.168.${ROLLNO_A}.20"
ADMIN_IP="192.168.${ROLLNO_A}.1"

echo "=== Setting VM1 Hostname ==="
sudo hostnamectl set-hostname "${VM1_HOSTNAME}"

echo "=== Configuring /etc/hosts for Name Resolution ==="
sudo sed -i '/api.lab.local/d' /etc/hosts
echo "${VM2_IP} api.lab.local" | sudo tee -a /etc/hosts

echo "=== Installing Nginx ==="
sudo apt-get update
sudo apt-get install -y nginx openssl curl

echo "=== Creating Web Root Directory ==="
sudo mkdir -p /var/www/app
sudo chown -R "$USER":"$USER" /var/www/app

echo "=== Generating Self-Signed TLS Certificate ==="
bash "$(dirname "$0")/generate-certs.sh" "${ROLLNO_A}" "${VM1_HOSTNAME}" "${VM1_IP}"

echo "=== Configuring Nginx ==="
sudo cp "$(dirname "$0")/nginx-vm1.conf" /etc/nginx/sites-available/lab
sudo ln -sf /etc/nginx/sites-available/lab /etc/nginx/sites-enabled/lab
sudo rm -f /etc/nginx/sites-enabled/default

sudo nginx -t
sudo systemctl reload nginx || sudo systemctl restart nginx

echo "=== Applying VM1 UFW Firewall Rules ==="
bash "$(dirname "$0")/ufw-vm1.sh" "${ROLLNO_A}"

echo "================================================================="
echo " VM1 Setup Completed Successfully!"
echo " Next step: Copy the compiled frontend files to /var/www/app:"
echo "   scp -r Frontend/out/* ubuntu@${VM1_IP}:/var/www/app/"
echo "================================================================="
