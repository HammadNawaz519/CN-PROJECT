# VM Deployment & Service Configuration Guide

**Course:** Data Communication and Computer Networks Lab — ITU  
**Operating System:** Ubuntu Server 22.04 / 24.04 LTS (No Desktop)  

---

## 1. Virtual Machine Hypervisor Setup

Create three virtual machines in VirtualBox / VMware:

| VM Name | CPU | RAM | Adapter 1 (NAT) | Adapter 2 (Host-Only) | Assigned Hostname |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **VM1** | 1 vCPU | 1024 MB | DHCP (Internet) | Static `192.168.XX.10/24` | `<rollnoA>-web` |
| **VM2** | 2 vCPUs | 2048 MB | DHCP (Internet) | Static `192.168.XX.20/24` | `<rollnoA>-api` |
| **VM3** | 2 vCPUs | 2048 MB | DHCP (Internet) | Static `192.168.XX.30/24` | `<rollnoA>-docker` |

> **Host-Only Network Setup:** In VirtualBox, open **Host Network Manager**. Configure IPv4 address `192.168.XX.1` with netmask `255.255.255.0`. **Uncheck/Disable the DHCP Server checkbox.**

---

## 2. Step-by-Step Configuration on VM1 (<rollnoA>-web)

Execute the following commands on VM1:

```bash
# 1. Set hostname
sudo hostnamectl set-hostname <rollnoA>-web

# 2. Configure static IP with Netplan
sudo nano /etc/netplan/00-installer-config.yaml
```
Paste configuration:
```yaml
network:
  version: 2
  ethernets:
    enp0s3:
      dhcp4: true
    enp0s8:
      dhcp4: false
      addresses: [192.168.XX.10/24]
```
Apply Netplan and secure permissions:
```bash
sudo chmod 600 /etc/netplan/00-installer-config.yaml
sudo netplan try
sudo netplan apply

# 3. Add VM2 to /etc/hosts
sudo bash -c 'echo "192.168.XX.20 api.lab.local" >> /etc/hosts'

# 4. Install Nginx and OpenSSL
sudo apt-get update
sudo apt-get install -y nginx openssl curl

# 5. Create web root directory
sudo mkdir -p /var/www/app
sudo chown -R $USER:$USER /var/www/app

# 6. Generate TLS Certificate
sudo mkdir -p /etc/ssl/lab
sudo openssl req -x509 -newkey rsa:2048 -nodes -days 365 \
  -keyout /etc/ssl/lab/web.key -out /etc/ssl/lab/web.crt \
  -subj "/CN=<rollnoA>-web" \
  -addext "subjectAltName=DNS:<rollnoA>-web,IP:192.168.XX.10"
sudo chmod 600 /etc/ssl/lab/web.key

# 7. Configure Nginx site
sudo nano /etc/nginx/sites-available/lab
# (Paste contents from deployment/vm/nginx-vm1.conf)
sudo ln -s /etc/nginx/sites-available/lab /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl reload nginx
```

Copy compiled static files from host to VM1:
```powershell
# From Windows PowerShell / WSL
scp -r Frontend/out/* ubuntu@192.168.XX.10:/var/www/app/
```

---

## 3. Step-by-Step Configuration on VM2 (<rollnoA>-api)

Execute the following commands on VM2:

```bash
# 1. Set hostname
sudo hostnamectl set-hostname <rollnoA>-api

# 2. Configure static IP with Netplan
sudo nano /etc/netplan/00-installer-config.yaml
```
Paste configuration:
```yaml
network:
  version: 2
  ethernets:
    enp0s3:
      dhcp4: true
    enp0s8:
      dhcp4: false
      addresses: [192.168.XX.20/24]
```
Apply Netplan:
```bash
sudo chmod 600 /etc/netplan/00-installer-config.yaml
sudo netplan apply

# 3. Install Node.js 20 LTS & PostgreSQL
sudo apt-get update
sudo apt-get install -y postgresql postgresql-contrib curl git
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# 4. Bind PostgreSQL to 127.0.0.1 only
# Verify in /etc/postgresql/16/main/postgresql.conf:
# listen_addresses = '127.0.0.1'
sudo systemctl restart postgresql

# 5. Create Dedicated Database User & DB
sudo -u postgres psql
CREATE USER shopy_user WITH PASSWORD 'ShopyLab2026!Secure';
CREATE DATABASE shopy_db OWNER shopy_user;
GRANT ALL PRIVILEGES ON DATABASE shopy_db TO shopy_user;
\q

# 6. Deploy Backend Application
sudo mkdir -p /opt/shopy/Backend
sudo chown -R $USER:$USER /opt/shopy
# Copy Backend folder from Host/WSL to /opt/shopy/Backend

cd /opt/shopy/Backend
npm install
npm run build

# Create .env
cat <<EOF > .env
PORT=8000
HOST=192.168.XX.20
LAB_IP=192.168.XX.20
NODE_ENV=production
DATABASE_URL=postgresql://shopy_user:ShopyLab2026!Secure@127.0.0.1:5432/shopy_db
JWT_SECRET=shopy_super_secret_jwt_key_cn_lab_2026_itu_must_be_min_32_chars
ENCRYPTION_KEY=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef
EOF

# Initialize schema and seed data
npx tsx src/db/init.ts
npx tsx src/db/seed.ts

# 7. Configure systemd service
sudo cp shopy-backend.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable shopy-backend
sudo systemctl start shopy-backend
sudo systemctl status shopy-backend
```

---

## 4. Socket Inspection & Conceptual Question

Execute socket inspection on both VMs:
```bash
sudo ss -tulnp
```

### Analysis of Socket Bindings:
- **`127.0.0.1:<port>` (Loopback):** The service is bound to the loopback virtual interface. The Linux networking stack only accepts TCP packets originating locally on the same kernel instance. External network frames cannot reach this socket under any circumstances. **PostgreSQL uses `127.0.0.1:5432`** because only the local backend process on VM2 needs database connectivity.
- **`0.0.0.0:<port>` (INADDR_ANY):** The service binds to every active network interface (loopback, host-only, NAT, etc.). This is convenient but violates least privilege by unintentionally exposing private services to all networks.
- **Specific IP `192.168.XX.20:8000`:** The backend binds strictly to VM2's host-only lab IP address. It accepts connections arriving on interface `enp0s8` (from VM1) but refuses any connections on other interfaces (such as NAT).
