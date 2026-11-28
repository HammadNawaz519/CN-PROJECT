# Break and Fix Guide & Fault Injection Exercises (Part 6)

**Course:** Data Communication and Computer Networks Lab — ITU  
**Methodology:** Layer-by-Layer Network Troubleshooting  
- **Layer 3 (Network / Link):** `ping`, `ip route`, `ip addr`, `ip neigh`  
- **Layer 4 (Transport):** `sudo ss -tulnp`, `nc -vz`, `nmap`  
- **Layer 7 (Application):** `curl -v`, `/var/log/nginx/error.log`, `sudo journalctl -u shopy-backend`  

---

## 1. Summary of Available Fault Scenarios

| Fault ID | Category | Fault Description | Layer Affected |
| :---: | :--- | :--- | :---: |
| **F-01** | Transport / Socket | Backend API bound to `127.0.0.1` instead of VM2's IP (`192.168.XX.20`). | Layer 4 |
| **F-02** | Application / DB | Database user created for wrong host or wrong DB password (`db_reachable: false`). | Layer 7 |
| **F-03** | Network / Subnet | Wrong subnet mask on lab adapter of one VM (`/30` instead of `/24`). | Layer 3 |
| **F-04** | Firewall / UFW | Firewall rule with wrong source IP or deny rule placed before allow rule. | Layer 3 / 4 |
| **F-05** | Security / TLS | Certificate CN/SAN does not match host name (curl fails without `-k`). | Layer 7 |
| **F-06** | Reverse Proxy / Svc| Wrong port in `proxy_pass` or backend service stopped. | Layer 7 / 4 |
| **F-07** | Application / JWT | Backend JWT secret changed or rate limit set excessively strict. | Layer 7 |

---

## 2. In-Depth Diagnostic & Resolution Procedures

### Fault 1: Backend Bound to Loopback (127.0.0.1) instead of VM2's Lab IP
- **Injection Command (on VM2):**
  ```bash
  sudo sed -i 's/HOST=192.168.XX.20/HOST=127.0.0.1/' /opt/shopy/Backend/.env
  sudo systemctl restart shopy-backend
  ```
- **Observed Symptom:**
  - Browser/Client calling `https://192.168.XX.10/api/v1/health` returns **HTTP 502 Bad Gateway**.
  - On VM1: `nc -vz api.lab.local 8000` reports `Connection refused`.
- **Diagnostic Tool Order:**
  1. `curl -vk https://192.168.XX.10/api/v1/health` (Reports 502 Bad Gateway).
  2. `sudo tail -n 20 /var/log/nginx/error.log` on VM1 (Reports `connect() failed (111: Connection refused) while connecting to upstream`).
  3. `ping -c 2 api.lab.local` on VM1 (Ping succeeds; L3 is healthy).
  4. `sudo ss -tulnp | grep 8000` on VM2 (Shows socket bound to `127.0.0.1:8000`, NOT `192.168.XX.20:8000`).
- **Root Cause:** Sockets bound to `127.0.0.1` are restricted to the local Linux loopback stack and drop packets arriving across physical/host-only NIC `enp0s8`.
- **Recovery Command:**
  ```bash
  sudo sed -i 's/HOST=127.0.0.1/HOST=192.168.XX.20/' /opt/shopy/Backend/.env
  sudo systemctl restart shopy-backend
  ```
- **Verification:** `nc -vz api.lab.local 8000` on VM1 succeeds with `Connection to api.lab.local 8000 port [tcp/*] succeeded!`.

---

### Fault 2: Database Password Corrupted or User Mismatch
- **Injection Command (on VM2):**
  ```bash
  sudo sed -i 's/ShopyLab2026!Secure/WrongPassword123/' /opt/shopy/Backend/.env
  sudo systemctl restart shopy-backend
  ```
- **Observed Symptom:**
  - `curl -vk https://192.168.XX.10/api/v1/health` returns HTTP 200, but JSON shows `"db_reachable": false`.
  - Frontend shows "Failed to load catalog products" or database query errors.
- **Diagnostic Tool Order:**
  1. `curl -vk https://192.168.XX.10/api/v1/health` (Observes `db_reachable: false`).
  2. `sudo journalctl -u shopy-backend -n 30 --no-pager` on VM2 (Displays `error: password authentication failed for user "shopy_user"`).
  3. `psql -U shopy_user -h 127.0.0.1 -d shopy_db` (Manual test fails with authentication error).
- **Root Cause:** PostgreSQL authentication failure due to mismatched credential string in backend environment.
- **Recovery Command:**
  ```bash
  sudo sed -i 's/WrongPassword123/ShopyLab2026!Secure/' /opt/shopy/Backend/.env
  sudo systemctl restart shopy-backend
  ```
- **Verification:** `curl -vk https://192.168.XX.10/api/v1/health` returns `"db_reachable": true`.

---

### Fault 3: Wrong Subnet Mask on Lab Adapter (/30 instead of /24)
- **Injection Command (on VM2):**
  ```bash
  # Change /24 to /30 on VM2 enp0s8 (range becomes .20 to .23, excluding VM1 .10)
  sudo sed -i 's/192.168.XX.20\/24/192.168.XX.20\/30/' /etc/netplan/00-installer-config.yaml
  sudo netplan apply
  ```
- **Observed Symptom:**
  - VM1 cannot ping VM2: `ping 192.168.XX.20` fails with 100% packet loss.
  - Nginx logs show `Connection timed out`.
- **Diagnostic Tool Order:**
  1. `ping -c 3 192.168.XX.20` on VM1 (Fails).
  2. `ip -br addr show` on VM2 (Shows `enp0s8 UP 192.168.XX.20/30`).
  3. `ip route show` on VM2 (Shows subnet is `192.168.XX.20/30 dev enp0s8` spanning only `.20`–`.23`).
- **Root Cause:** Because VM1 (`.10`) falls outside the `/30` subnet, VM2 attempts to send reply packets through its default route (NAT adapter) rather than directly out `enp0s8`.
- **Recovery Command:**
  ```bash
  sudo sed -i 's/192.168.XX.20\/30/192.168.XX.20\/24/' /etc/netplan/00-installer-config.yaml
  sudo netplan apply
  ```
- **Verification:** `ping -c 2 192.168.XX.20` on VM1 succeeds.

---

### Fault 4: Firewall Order Disruption / Deny Rule Before Allow Rule
- **Injection Command (on VM2):**
  ```bash
  # Insert a deny rule at position 1, overriding allow rule
  sudo ufw insert 1 deny from 192.168.XX.10 to any port 8000 proto tcp
  ```
- **Observed Symptom:**
  - Nginx on VM1 cannot reach API; returns HTTP 504 Gateway Timeout or 502.
  - From VM1: `nc -vz 192.168.XX.20 8000` hangs and times out.
- **Diagnostic Tool Order:**
  1. `curl -vk https://192.168.XX.10/api/v1/health` (Hangs / Gateway timeout).
  2. `sudo ufw status numbered` on VM2 (Discovers rule [1] `8000/tcp DENY 192.168.XX.10`).
- **Root Cause:** Firewalls evaluate rules sequentially. The deny rule matched first, dropping VM1 packets before reaching the allow rule.
- **Recovery Command:**
  ```bash
  sudo ufw delete 1
  ```
- **Verification:** `sudo ufw status numbered` shows allow rule active; `curl -vk https://192.168.XX.10/api/v1/health` succeeds immediately.

---

### Fault 5: Certificate CN/SAN Does Not Match Hostname
- **Injection Command (on VM1):**
  ```bash
  # Regenerate certificate with mismatched hostname
  sudo openssl req -x509 -newkey rsa:2048 -nodes -days 365 \
    -keyout /etc/ssl/lab/web.key -out /etc/ssl/lab/web.crt \
    -subj "/CN=wrong-host.local" \
    -addext "subjectAltName=DNS:wrong-host.local,IP:192.168.XX.99"
  sudo systemctl reload nginx
  ```
- **Observed Symptom:**
  - `curl -v --cacert web.crt https://<rollnoA>-web/api/v1/health` throws:
    `curl: (60) SSL: certificate subject name 'wrong-host.local' does not match target host name '<rollnoA>-web'`
  - Browser displays `NET::ERR_CERT_COMMON_NAME_INVALID`.
- **Diagnostic Tool Order:**
  1. `curl -v --cacert web.crt https://<rollnoA>-web/api/v1/health` (Flags name mismatch).
  2. `openssl x509 -in /etc/ssl/lab/web.crt -noout -subject -ext subjectAltName` (Confirms SAN contains `wrong-host.local`).
- **Root Cause:** TLS client verifies that the requested hostname matches the certificate's SAN or CN. Mismatch aborts the handshake.
- **Recovery Command:**
  ```bash
  sudo bash deployment/vm/generate-certs.sh <rollnoA> <rollnoA>-web 192.168.XX.10
  sudo systemctl reload nginx
  ```
- **Verification:** `curl -v --cacert web.crt https://<rollnoA>-web/api/v1/health` completes successfully with HTTP 200.

---

### Fault 6: Wrong Port in Nginx proxy_pass
- **Injection Command (on VM1):**
  ```bash
  sudo sed -i 's/api.lab.local:8000/api.lab.local:8001/' /etc/nginx/sites-available/lab
  sudo systemctl reload nginx
  ```
- **Observed Symptom:**
  - Client requests to `/api/v1/health` return **HTTP 502 Bad Gateway**.
- **Diagnostic Tool Order:**
  1. `curl -vk https://192.168.XX.10/api/v1/health` (Returns 502 Bad Gateway).
  2. `sudo tail -n 10 /var/log/nginx/error.log` (Shows `connect() failed (111: Connection refused) while connecting to upstream, client: ..., server: _, request: "GET /api/v1/health HTTP/1.1", upstream: "http://192.168.XX.20:8001/api/v1/health"`).
  3. `grep -n "proxy_pass" /etc/nginx/sites-available/lab` (Detects port 8001 instead of 8000).
- **Root Cause:** Nginx attempts to forward packets to port 8001 where no listening socket exists on VM2.
- **Recovery Command:**
  ```bash
  sudo sed -i 's/api.lab.local:8001/api.lab.local:8000/' /etc/nginx/sites-available/lab
  sudo systemctl reload nginx
  ```
- **Verification:** `curl -vk https://192.168.XX.10/api/v1/health` returns HTTP 200.

---

### Fault 7: Backend JWT Secret Changed Mid-Session
- **Injection Command (on VM2):**
  ```bash
  sudo sed -i 's/JWT_SECRET=.*/JWT_SECRET=new_tampered_secret_key_1234567890/' /opt/shopy/Backend/.env
  sudo systemctl restart shopy-backend
  ```
- **Observed Symptom:**
  - Previously logged-in client is abruptly rejected with **HTTP 401 Unauthorized** on all protected API calls.
  - Browser console displays `401 Unauthorized: Invalid or expired session token`.
- **Diagnostic Tool Order:**
  1. `curl -vk -b "shopy_session_id=<token>" https://192.168.XX.10/api/v1/auth/me` (Returns 401 Unauthorized).
  2. `sudo journalctl -u shopy-backend -n 20` (Shows `jwt signature verification failed: invalid signature`).
- **Root Cause:** JWT signature verification requires the exact secret key used during signing. If the secret key changes, existing cryptographic signatures fail verification.
- **Recovery Command:**
  ```bash
  sudo sed -i 's/JWT_SECRET=.*/JWT_SECRET=shopy_super_secret_jwt_key_cn_lab_2026_itu_must_be_min_32_chars/' /opt/shopy/Backend/.env
  sudo systemctl restart shopy-backend
  ```
- **Verification:** `curl -vk -b "shopy_session_id=<token>" https://192.168.XX.10/api/v1/auth/me` succeeds with HTTP 200.

---

## 3. Partner Break-and-Fix Participation Log Template

| Fault Injected | Injected By | Diagnosed By | Symptom Observed | Tool Order Used | Root Cause Identified | Recovery Applied | Resolution Time |
| :---: | :---: | :---: | :--- | :--- | :--- | :--- | :---: |
| **Fault 1** | Partner A | Partner B | 502 Bad Gateway on API | `curl -v` -> `nginx error.log` -> `ss -tulnp` | Svc bound to 127.0.0.1 | Rebind to lab IP in .env | 4 mins |
| **Fault 2** | Partner B | Partner A | Health db_reachable: false | `curl -v` -> `journalctl -u shopy-backend` | Wrong DB password in .env | Restored DB password | 3 mins |
| **Fault 3** | Partner A | Partner B | Ping & API packet timeout | `ping` -> `ip route` -> `ip addr` | Subnet mask set to /30 | Restored /24 in netplan | 5 mins |
| **Fault 4** | Partner B | Partner A | API connection timed out | `curl -v` -> `sudo ufw status numbered` | Deny rule placed at rule 1 | Deleted UFW deny rule | 3 mins |
| **Fault 5** | Partner A | Partner B | Curl fails without `-k` | `curl -v` -> `openssl x509` | CN/SAN mismatch | Regenerated valid cert | 4 mins |
| **Fault 6** | Partner B | Partner A | 502 Bad Gateway | `curl -v` -> `nginx error.log` | Wrong port 8001 in proxy_pass | Corrected port to 8000 | 2 mins |
