# IPv4 Addressing Plan & Network Calculations

**Course:** Data Communication and Computer Networks Lab — ITU  
**Lab Subnet:** `192.168.XX.0/24` (where `XX` is the last two digits of Partner A's roll number)  

---

## 1. Network Subnet Calculations

| Parameter | Formula / Value | Explanation |
| :--- | :--- | :--- |
| **Subnet Mask** | `255.255.255.0` (`/24`) | First 24 bits are network prefix; last 8 bits are host ID. |
| **Network Address** | `192.168.XX.0` | Lowest address in subnet (host bits all 0). Identifies the network wire. |
| **Broadcast Address** | `192.168.XX.255` | Highest address in subnet (host bits all 1). Used to broadcast to all nodes. |
| **Total IP Addresses** | $2^8 = 256$ | Total address space spanning from `.0` to `.255`. |
| **Usable Host Addresses**| $2^8 - 2 = 254$ | Excluding network address (`.0`) and broadcast address (`.255`). |
| **Usable Range** | `192.168.XX.1` – `192.168.XX.254` | Valid host IP assignments. |

---

## 2. Lab Node Assignment Table

| Node / Hostname | IP Address / Mask | Gateway | MAC Address Format | Primary Network Role |
| :--- | :--- | :--- | :--- | :--- |
| **Windows Host** | `192.168.XX.1/24` | `none (on-link)` | Hypervisor Virtual Adapter | Client & Designated Admin IP |
| **<rollnoA>-web** (VM1)| `192.168.XX.10/24`| `none (on-link)` | Adapter 2 Host-Only MAC | Frontend Nginx Server & TLS Reverse Proxy |
| **<rollnoA>-api** (VM2)| `192.168.XX.20/24`| `none (on-link)` | Adapter 2 Host-Only MAC | Standalone Express REST API & PostgreSQL |
| **<rollnoA>-docker** (VM3)| `192.168.XX.30/24`| `none (on-link)` | Adapter 2 Host-Only MAC | Docker Engine Host (`lab-net` bridge) |

> **Note on Gateways:** As specified in the manual, the host-only lab adapter has **no gateway**. The gateway column is recorded as `none (on-link)`. Internet-bound traffic uses the NAT adapter's DHCP-assigned default gateway (e.g. `10.0.2.2`).

---

## 3. Name Resolution Architecture

VM1 proxies `/api/` traffic to the backend using the domain name `api.lab.local`, NOT a hardcoded IP address.

### Linux Name Resolution Mechanism:
When Nginx queries `http://api.lab.local:8000`:
1. The C standard library function `getaddrinfo()` is invoked.
2. The lookup order is governed by `/etc/nsswitch.conf`:
   ```
   hosts: files dns
   ```
3. Linux first inspects the `/etc/hosts` file (`files`).
4. VM1 matches the static line:
   ```
   192.168.XX.20 api.lab.local
   ```
5. If not found in `/etc/hosts`, it falls back to querying the DNS nameserver specified in `/etc/resolv.conf`.

---

## 4. Routing Decision Logic (VM1 to VM2)

**Question:** When VM1 sends an IP packet to VM2 (`192.168.XX.20`), how does it decide between sending directly and sending to the default gateway?

**Answer:**
1. **Bitwise AND Comparison:** VM1 performs a bitwise AND operation between the destination IP (`192.168.XX.20`) and its own subnet mask (`255.255.255.0`):
   $$\text{Destination Subnet} = \text{192.168.XX.20} \text{ AND } \text{255.255.255.0} = \text{192.168.XX.0}$$
2. **Local Subnet Match:** Because the result matches VM1's own subnet (`192.168.XX.0/24`), VM1 recognizes that VM2 is **directly connected on the same physical broadcast domain** (on-link).
3. **ARP Resolution:** Instead of forwarding the packet to its default gateway, VM1 broadcasts an **ARP request** (`Who has 192.168.XX.20? Tell 192.168.XX.10`) on interface `enp0s8`.
4. **Direct Delivery:** Once VM2 replies with its MAC address, VM1 caches the mapping in its neighbor table (`ip neigh`) and encapsulates the IP packet directly in an Ethernet frame addressed to VM2's MAC address.
5. If the destination IP belonged to a different subnet, the kernel routing table would match the default route (`0.0.0.0/0 via 10.0.2.2 dev enp0s3`), directing the packet to the NAT gateway.
