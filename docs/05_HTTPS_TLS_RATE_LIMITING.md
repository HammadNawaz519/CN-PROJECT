# HTTPS, TLS & Nginx Rate Limiting (Part 3)

**Course:** Data Communication and Computer Networks Lab — ITU  
**Protocol Focus:** TLS 1.2 / TLS 1.3, X.509 Certificates, HTTP/1.1 Strict Rate Limiting  

---

## 1. Nginx Configuration Breakdown

The Nginx configuration on VM1 implements four key architectural requirements:

### 1.1 HTTP to HTTPS Permanent Redirection (301)
```nginx
server {
    listen 80 default_server;
    return 301 https://$host$request_uri;
}
```
**Justification:** Port 80 is kept open with a 301 redirect rather than closed because ordinary web browsers default to HTTP on initial user entry (e.g. typing `192.168.XX.10`). A 301 Permanent Redirect seamlessly upgrades client plaintext requests to encrypted TLS before any sensitive payload or cookie is transmitted over the wire.

### 1.2 Modern Cryptographic Ciphers & TLS Versions
```nginx
ssl_protocols TLSv1.2 TLSv1.3;
ssl_prefer_server_ciphers on;
```
Disallows legacy, broken cryptographic protocols (SSLv2, SSLv3, TLS 1.0, and TLS 1.1) vulnerable to POODLE, BEAST, and SWEET32 attacks.

### 1.3 Login Endpoint Rate Limiter (Token Bucket Algorithm)
```nginx
limit_req_zone $binary_remote_addr zone=login:10m rate=5r/m;

location = /api/v1/auth/login {
    limit_req zone=login burst=3 nodelay;
    limit_req_status 429;
    proxy_pass http://api.lab.local:8000;
}
```
- `rate=5r/m`: Enforces a steady-state limit of 1 request every 12 seconds per client IP.
- `burst=3 nodelay`: Accommodates up to 3 immediate burst requests without queuing delay.
- `limit_req_status 429`: Returns HTTP 429 (Too Many Requests) once the burst threshold is exceeded, actively defending against brute-force credential stuffing.

---

## 2. TLS Verification Procedures

### Test 1: Insecure Handshake Inspection (Bypassing CA Trust)
```bash
curl -vk https://192.168.XX.10/api/v1/health
```
**Expected Observation:** Handshake completes successfully; negotiated TLS version (TLSv1.3), cipher suite (e.g. `TLS_AES_256_GCM_SHA384`), and server certificate subject (`CN=<rollnoA>-web`) are displayed.

### Test 2: Deep SSL Socket Inspection
```bash
openssl s_client -connect 192.168.XX.10:443
```
**Expected Observation:** Full certificate chain displayed, self-signed issuer recognized, handshake verification return code 18 (`self-signed certificate`).

### Test 3: Proper Certificate Validation (Without `-k`)
```bash
# 1. Add hostname to client's hosts file
# Windows: C:\Windows\System32\drivers\etc\hosts
# Linux: /etc/hosts
# 192.168.XX.10 <rollnoA>-web

# 2. Run curl specifying CA certificate
curl -v --cacert web.crt https://<rollnoA>-web/api/v1/health
```
**Expected Observation:** Handshake succeeds without `-k`. Curl validates the server identity against the SAN extension `DNS:<rollnoA>-web`, proving strict hostname verification.

---

## 3. Rate Limit Verification Loop

Execute from the client (PowerShell or Bash):

```bash
for i in $(seq 1 20); do
  curl -sk -o /dev/null -w "%{http_code}\n" -X POST https://192.168.XX.10/api/v1/auth/login
done
```

**Expected HTTP Status Sequence:**
- Requests 1 to 4: `400` or `401` (Allowed through to backend, rejecting missing credentials)
- Requests 5 to 20: `429` (Nginx rate limiter active, dropped before reaching backend)

Matching lines in `/var/log/nginx/error.log`:
```
limiting requests, excess: 3.120 by zone "login", client: 192.168.XX.1, server: _, request: "POST /api/v1/auth/login HTTP/1.1"
```

---

## 4. Theory & Written Answers

### Q1: Why does the browser warn about a self-signed certificate? What does a Certificate Authority (CA) add?
**Answer:** A web browser maintains a pre-installed root trust store containing verified public keys of commercial Certificate Authorities (e.g., DigiCert, Let's Encrypt). When a server presents a self-signed certificate, there is no cryptographic chain of trust linking back to an already trusted root. An attacker mounting an active Man-in-the-Middle (MITM) attack could forge their own self-signed certificate with the exact same hostname. A trusted CA cryptographically signs certificates only after verifying domain ownership (DV/OV/EV), ensuring that the server's public key genuinely belongs to the domain owner.

### Q2: The hop from VM1 to VM2 is plain HTTP inside the private network. What can an attacker see or change? Why does the Secure cookie flag still work? How would you protect that hop?
**Answer:** 
1. **Attacker Capabilities:** An attacker positioned inside the private network (e.g. via ARP poisoning or promiscuous packet sniffing) can inspect unencrypted HTTP payloads containing plaintext JSON, customer orders, and API responses. They can also tamper with API requests and responses in transit.
2. **Why Secure Cookie Flag Works:** The browser is communicating exclusively with VM1 over HTTPS (`https://192.168.XX.10`). Because the browser establishes an encrypted TLS session with Nginx, it considers the connection secure and attaches the `Secure` cookie. Express on VM2 trusts the `X-Forwarded-Proto: https` header sent by Nginx (`app.set('trust proxy', true)`), which informs Express that the client-facing hop was HTTPS.
3. **Protecting the Private Hop:** Configure Backend TLS on VM2 by generating a separate certificate for `api.lab.local`, enabling HTTPS on Express, and configuring Nginx with `proxy_pass https://api.lab.local:8000;` alongside `proxy_ssl_verify on;` and `proxy_ssl_trusted_certificate /etc/ssl/lab/api.crt;`.
