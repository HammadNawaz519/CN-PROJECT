# Stateful Firewall Configuration & Verification (Part 4)

**Course:** Data Communication and Computer Networks Lab — ITU  
**Firewall Technology:** Uncomplicated Firewall (UFW) / Netfilter / iptables  

---

## 1. Firewall Rule Matrices

### VM1 (<rollnoA>-web)
| Port / Proto | Allowed Source | Rule Purpose | Rationale |
| :--- | :--- | :--- | :--- |
| `443/tcp` | `Anywhere` | HTTPS Web Traffic | Public customer & admin storefront access |
| `80/tcp` | `Anywhere` | HTTP to HTTPS Redirect | Upgrade plaintext initial connections to TLS |
| `22/tcp` | `192.168.XX.1` only | SSH Administration | Restricted strictly to admin host IP address |
| *All others* | *Blocked* | Default Deny Incoming | Principle of Least Privilege |

### VM2 (<rollnoA>-api)
| Port / Proto | Allowed Source | Rule Purpose | Rationale |
| :--- | :--- | :--- | :--- |
| `8000/tcp` | `192.168.XX.10` only | API Access | Only Nginx on VM1 is permitted to call backend API |
| `22/tcp` | `192.168.XX.1` only | SSH Administration | Restricted strictly to admin host IP address |
| `5432/tcp` | `Nobody (No rule)`| PostgreSQL Database | Bound strictly to `127.0.0.1`; never exposed to network |
| *All others* | *Blocked* | Default Deny Incoming | Principle of Least Privilege |

---

## 2. Firewall Test Table (Before vs After)

Run from a third machine (Client Host or VM3):
```bash
nmap -Pn -p 22,80,443,8000,5432 192.168.XX.10
nmap -Pn -p 22,80,443,8000,5432 192.168.XX.20
```

| Test Description | Source Node | Destination Socket | Expected Behavior | Observed State (Nmap / Curl) |
| :--- | :--- | :--- | :--- | :--- |
| **HTTPS Web Request** | Client (`.1`) | VM1:443 | **Allowed** | Port `443/tcp open` (HTTP 200 response) |
| **HTTP Redirect** | Client (`.1`) | VM1:80 | **Allowed** | Port `80/tcp open` (HTTP 301 response) |
| **Direct API Connection**| Client (`.1`) | VM2:8000 | **Blocked** | Port `8000/tcp filtered` (Packet dropped by UFW) |
| **Proxied API Connection**| VM1 (`.10`) | VM2:8000 | **Allowed** | Port `8000/tcp open` (HTTP 200/401 response) |
| **Database from Client** | Client (`.1`) | VM2:5432 | **Not Reachable**| Port `5432/tcp filtered` (Packet dropped by UFW) |
| **Database from VM1** | VM1 (`.10`) | VM2:5432 | **Not Reachable**| Port `5432/tcp filtered` (No rule, kernel drops) |
| **Database from Backend**| VM2 (localhost) | `127.0.0.1:5432` | **Allowed** | Loopback connection established (psql active) |
| **Arbitrary Port Probe** | Client (`.1`) | VM1:8080 | **Blocked** | Port `8080/tcp filtered` (Dropped by UFW) |

---

## 3. Difference Between Port States: Closed vs Filtered

- **Closed Port (`RST` received):** Before UFW is enabled, scanning port 5432 from an external machine yields `closed`. The packet traverses the wire, reaches VM2's network stack, and the kernel discovers that no process is listening on `192.168.XX.20:5432`. The kernel immediately generates a TCP `RST/ACK` control packet and sends it back to the scanner.
- **Filtered Port (No reply / Timeout):** After UFW is enabled, scanning port 5432 yields `filtered`. The packet arrives at the VM2 network interface and enters the Netfilter `INPUT` chain. Because no allow rule matches, UFW's default policy drops the packet silently (`DROP`). No response is transmitted, forcing the scanner to time out after multiple retransmissions.

---

## 4. Theory & Written Answers

### Q1: What is the difference between `ufw deny` (DROP) and `ufw reject`? How does each look in nmap?
**Answer:** 
- `ufw deny` silently discards incoming packets with no notification sent back to the initiator. In `nmap`, this state is reported as **`filtered`** due to packet timeouts. It conceals the active existence of the host on that port.
- `ufw reject` drops the packet but actively sends back an error message (a TCP `RST` frame for TCP, or an ICMP Port Unreachable error for UDP). In `nmap`, this state is reported as **`closed`**.

### Q2: UFW is stateful. Why do you not need a rule for reply packets?
**Answer:** UFW relies on the Netfilter connection tracking module (`conntrack`). When an outbound TCP connection is initiated or an allowed inbound handshake completes, `conntrack` records the 5-tuple (source IP, source port, destination IP, destination port, protocol) in its state table with status `ESTABLISHED` or `RELATED`. UFW maintains an internal default rule that automatically accepts all packets matching existing state table entries. Thus, return/reply traffic is permitted without manual return rules.

### Q3: Why does the order of firewall rules matter?
**Answer:** Firewall rule tables are evaluated **top-down (first match wins)**. As soon as a packet matches a rule's criteria (e.g. source IP, destination port, action), that action is executed immediately, and evaluation terminates. If a broad `deny from any` rule is placed above a specific `allow from 192.168.XX.1 port 22` rule, the deny rule matches first, dropping administrative SSH traffic and permanently locking out the administrator.

### Q4: VM1 and VM2 are in the same subnet, yet VM1 cannot reach the database on VM2. The database listens only on 127.0.0.1 and the firewall has no rule for port 5432. Why keep both protections, and which principle does this show?
**Answer:** This demonstrates the **Defense-in-Depth** principle. Relying on a single line of defense creates a single point of failure. If the database configuration is accidentally reconfigured to bind to `0.0.0.0` during an update, the firewall's default deny rule still prevents VM1 and outside nodes from connecting. Conversely, if an administrator temporarily flushes or misconfigures UFW rules, the kernel loopback socket binding (`127.0.0.1`) continues to physically isolate PostgreSQL from external network interfaces.
