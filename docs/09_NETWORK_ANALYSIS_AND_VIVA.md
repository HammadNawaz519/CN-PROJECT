# Network Analysis, Theoretical Answers & Viva Preparation Guide

**Course:** Data Communication and Computer Networks Lab — ITU  
**Instructor:** Mr. Zeeshan Ali  
**Scope:** Complete theoretical answers to all questions across Parts 1–6 of the project manual.

---

## Part 1: Application Architecture & Cryptography

### 1.1 Why is a signed JWT NOT an encrypted JWT?
- **JSON Web Signature (JWS):** The JWT token used in this project conforms to the JWS standard (`RFC 7515`). It consists of three Base64URL-encoded segments separated by periods: `Header.Payload.Signature`. The payload is **NOT encrypted**; it is merely encoded. Anyone who intercepts the token can decode the Base64 string and read all claims (e.g., `userId`, `email`, `role`).
- **Signature Purpose:** The signature provides **Integrity** (detects tampering) and **Authenticity** (verifies that the backend signed the token). If an attacker modifies the payload (such as altering `"role": "user"` to `"role": "admin"`), the backend's HMAC-SHA256 signature calculation will not match, and the token will be rejected.
- **Encryption (JWE - RFC 7516):** An encrypted JWT encrypts the payload using symmetric or asymmetric encryption, providing **Confidentiality**. In our application, confidentiality of sensitive at-rest data (such as customer phone numbers) is achieved through explicit **AES-256-GCM** encryption before database storage, while the session token itself relies on JWS for lightweight stateless verification.

### 1.2 Difference between Application-Layer Block (401/403) and Firewall Block
| Comparison Dimension | Application-Layer Block (401 / 403) | Firewall-Layer Block (UFW DROP) |
| :--- | :--- | :--- |
| **OSI Layer** | Layer 7 (Application Layer) | Layer 3 / Layer 4 (Network / Transport) |
| **TCP 3-Way Handshake**| **Completed successfully** (`SYN` -> `SYN/ACK` -> `ACK`). | **Never completes**; initial `SYN` packet is dropped. |
| **TLS Handshake** | **Completed successfully**; encrypted tunnel established. | **Never occurs**. |
| **Client Observation** | Fast response; receives HTTP status code with JSON body: `{"success":false,"error":"Authentication required"}`. | Client hangs until timeout: `curl: (28) Failed to connect to 192.168.XX.20 port 8000: Connection timed out`. |
| **Server Log Entry** | Logged in Nginx access log and backend server logs. | Not visible to application logs; visible only in `dmesg` or `/var/log/ufw.log`. |

---

## Part 2: Network Design, Addressing & Routing

### 2.1 IPv4 Subnet Mathematics (`192.168.XX.0/24`)
- **Network Address:** `192.168.XX.0` (Identifies the wire; all host bits are binary 0).
- **Broadcast Address:** `192.168.XX.255` (Target for local Layer 2/3 broadcasts; all host bits are binary 1).
- **Subnet Mask:** `255.255.255.0` (First 24 bits are 1s).
- **Usable Host Addresses:** $2^{(32 - 24)} - 2 = 256 - 2 = 254$ usable IP addresses spanning `192.168.XX.1` to `192.168.XX.254`.

### 2.2 Routing Decision Logic (Direct vs Default Gateway)
When VM1 (`192.168.XX.10/24`) transmits an IP datagram to VM2 (`192.168.XX.20`):
1. **Mask Evaluation:** VM1 performs a logical bitwise AND on the destination IP with its configured netmask:
   $$\text{192.168.XX.20} \text{ AND } \text{255.255.255.0} = \text{192.168.XX.0}$$
2. **Route Match:** This matches the kernel routing table entry `192.168.XX.0/24 dev enp0s8 proto kernel scope link src 192.168.XX.10`.
3. **On-Link ARP Resolution:** Because the destination is on-link (local subnet), VM1 checks its ARP cache (`ip neigh`). If empty, it broadcasts an **ARP Request** (`Who has 192.168.XX.20?`). Upon receiving VM2's MAC address, VM1 transmits the frame directly to VM2 without touching the default gateway.
4. **Default Gateway Usage:** If the destination IP were external (e.g. `8.8.8.8`), the bitwise AND would not match the local subnet. VM1 would look up the default route (`default via 10.0.2.2 dev enp0s3`) and forward the frame to the NAT gateway's MAC address for routing.

### 2.3 Name Resolution Order & DNS Comparison
- **Lookup Order:** Governed by `/etc/nsswitch.conf` under the directive `hosts: files dns`.
  1. `files`: First checks `/etc/hosts` for static name-to-IP mappings.
  2. `dns`: If not found in `/etc/hosts`, queries the DNS nameserver specified in `/etc/resolv.conf`.
- **How setup changes with a DNS Server:**
  Instead of manually maintaining `/etc/hosts` on every VM, a local DNS daemon (such as BIND9 or dnsmasq) would be deployed. The DNS server would host a forward lookup zone for `lab.local`, mapping `api.lab.local` to `192.168.XX.20`. VMs would configure `/etc/resolv.conf` to point to the DNS server IP, enabling centralized management.

### 2.4 Socket Listening Differences (`127.0.0.1` vs `0.0.0.0` vs Specific IP)
- **`127.0.0.1` (Loopback):** Traffic never leaves the local Linux kernel network stack. External network packets are rejected by definition. **PostgreSQL binds to `127.0.0.1:5432`** so only the local backend process on VM2 can connect.
- **`0.0.0.0` (INADDR_ANY):** Binds to all present and future network interfaces (loopback, host-only, NAT). Violates least privilege by unintentionally exposing internal services to the NAT or public interfaces.
- **Specific IP (`192.168.XX.20:8000`):** The backend binds strictly to the private host-only adapter. Connections arriving via the NAT adapter are refused by the kernel, enforcing network segmentation.

---

## Part 3: HTTPS & TLS Implementation

### 3.1 Handshake Analysis & Certificate Details
- **Negotiated TLS Version:** TLSv1.3 (or TLSv1.2 based on client cipher suite).
- **Negotiated Cipher Suite:** `TLS_AES_256_GCM_SHA384` (Provides Perfect Forward Secrecy via ephemeral ECDHE key exchange and authenticated encryption via AES-256-GCM).
- **Certificate Properties:**
  - Subject: `CN=<rollnoA>-web`
  - Issuer: `CN=<rollnoA>-web` (Self-signed)
  - Validity: 365 days
  - Subject Alternative Name (SAN): `DNS:<rollnoA>-web, IP:192.168.XX.10`

### 3.2 Private Hop Security (VM1 to VM2)
- **Attacker Threat:** In the default architecture, the hop from VM1 to VM2 is plaintext HTTP over the private host-only network. An attacker with access to VM3 or hypervisor sniffing could observe API requests, decrypted customer records, and session tokens.
- **Why Secure Cookies Still Work:** The Secure cookie attribute is enforced by the client browser based on its direct HTTPS connection to VM1 (`https://192.168.XX.10`). Express on VM2 honors the `X-Forwarded-Proto: https` header forwarded by Nginx (`trust proxy: true`).
- **Remediation:** Implement mutual TLS or HTTPS between VM1 and VM2 using a private internal certificate authority or backend self-signed certificate, updating Nginx to `proxy_pass https://api.lab.local:8000;` with `proxy_ssl_verify on;`.

---

## Part 4: Firewalling & Packet Filtering

### 4.1 `ufw deny` (DROP) vs `ufw reject`
- `ufw deny` silently drops the packet. In `nmap`, it appears as **`filtered`** because the scanner must wait for retransmission timeouts.
- `ufw reject` actively responds with a TCP `RST` or ICMP Port Unreachable packet. In `nmap`, it appears as **`closed`**.

### 4.2 Stateful Tracking via conntrack
UFW is built on top of Netfilter's `conntrack` subsystem. When an outgoing connection is initiated (or an incoming connection is permitted), `conntrack` creates an entry tracking the TCP connection state. Return packets match the `ESTABLISHED,RELATED` state rule, allowing replies back through the firewall automatically without explicit return rules.

### 4.3 Rule Order Matters
Firewall rule tables are evaluated **first-match-wins**. If a general deny rule precedes a specific allow rule, packets are dropped before the allow rule is ever inspected.

---

## Part 5: Containers vs Virtual Machines

### 5.1 Embedded Docker DNS vs Default Bridge
The default bridge network (`docker0`) lacks automatic service discovery for backward compatibility; containers must use hardcoded IP addresses or legacy `--link`. User-defined bridge networks (like `lab-net`) activate Docker's internal DNS resolver at `127.0.0.11`, which dynamically resolves container names (`web`, `api`, `db`) to their bridge IP addresses.

### 5.2 Packet Flow for Published Port 443 (DNAT)
When an external client sends a packet to VM3 on port 443:
1. Packet enters Netfilter `PREROUTING` chain in the `nat` table.
2. Kernel executes DNAT rule: modifies destination IP from host IP (`192.168.XX.30`) to container bridge IP (`172.18.0.4`).
3. Kernel forwards packet across bridge `lab-net` to the web container's virtual ethernet interface.
4. When container replies, the kernel's `conntrack` table automatically applies SNAT (Source NAT) in reverse, rewriting the source IP back to `192.168.XX.30` before transmission to the client.
