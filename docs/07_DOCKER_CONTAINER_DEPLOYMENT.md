# Docker Container Deployment & Networking Analysis (Part 5)

**Course:** Data Communication and Computer Networks Lab — ITU  
**Platform:** Ubuntu Server VM3 (<rollnoA>-docker) with Docker Engine  
**Orchestration:** Docker Compose (`docker-compose.yml`)  

---

## 1. Containerized Architecture Overview

Part 5 redeploys the identical three-tier SHOPY application within isolated Linux containers on VM3 (`192.168.XX.30`):

```
                       Host: VM3 (<rollnoA>-docker, 192.168.XX.30)
                                          │
                     ┌────────────────────┴────────────────────┐
                     │          iptables DNAT / PREROUTING     │
                     │          Port 443 -> 172.18.0.2:443     │
                     └────────────────────┬────────────────────┘
                                          │
         ┌────────────────────────────────▼────────────────────────────────┐
         │             User-Defined Docker Bridge: lab-net                 │
         │                   Subnet: 172.18.0.0/16                         │
         │                                                                 │
         │   ┌────────────────┐   DNS: "api"   ┌────────────────┐          │
         │   │   Container:   │───────────────>│   Container:   │          │
         │   │      web       │   HTTP :8000   │      api       │          │
         │   │ (Nginx + TLS)  │                │ (Express API)  │          │
         │   └────────────────┘                └────────┬───────┘          │
         │                                              │                  │
         │                                              │ DNS: "db"        │
         │                                              │ TCP :5432        │
         │                                              ▼                  │
         │                                     ┌────────────────┐          │
         │                                     │   Container:   │          │
         │                                     │       db       │          │
         │                                     │ (PostgreSQL 16)│          │
         │                                     └────────────────┘          │
         └─────────────────────────────────────────────────────────────────┘
```

---

## 2. Docker Network Inspection Commands & Evidence

Execute the following commands on VM3:

### Command 1: List Docker Networks
```bash
docker network ls
```
**Observation:** Displays `bridge` (default), `host`, `none`, and the custom user-defined bridge network `lab-net`.

### Command 2: Deep Inspection of `lab-net`
```bash
docker network inspect lab-net
```
**Observation:**
- Subnet: `172.18.0.0/16` (or auto-assigned IPAM range)
- Gateway: `172.18.0.1` (virtual bridge interface `br-<id>` on host)
- Containers connected:
  - `web` (IP: `172.18.0.4`, MAC: `02:42:ac:12:00:04`)
  - `api` (IP: `172.18.0.3`, MAC: `02:42:ac:12:00:03`)
  - `db`  (IP: `172.18.0.2`, MAC: `02:42:ac:12:00:02`)

### Command 3: Docker Internal Embedded DNS Verification
```bash
docker exec web getent hosts api
docker exec web getent hosts db
```
**Observation:**
- `getent hosts api` resolves immediately to `172.18.0.3`.
- `getent hosts db` resolves immediately to `172.18.0.2`.
- Demonstrates embedded Docker DNS server operating on `127.0.0.11:53` inside the container namespaces.

### Command 4: Host Bridge Interface Inspection
```bash
ip addr show
```
**Observation:** Identifies the virtual bridge network interface `br-<network-id>` on VM3 possessing the gateway IP `172.18.0.1/16` and virtual ethernet pairs (`veth*`).

### Command 5: Kernel NAT / iptables Table Inspection
```bash
sudo iptables -t nat -L -n -v
```
**Observation:**
- In the `PREROUTING` chain: Packets arriving on VM3 interface `enp0s8` for port `443` match the rule jumping to chain `DOCKER`.
- In the `DOCKER` chain: A `DNAT` (Destination NAT) rule rewrites the destination IP from `192.168.XX.30:443` to the web container's private bridge address `172.18.0.4:443`.
- Notice that neither port `8000` nor port `5432` has a DNAT entry, verifying that backend and database sockets are inaccessible from outside VM3.

---

## 3. Comparison Matrix: Two VMs vs Docker Containers

| Architectural Aspect | Two Virtual Machines (Parts 2 to 4) | Docker Containers (Part 5) |
| :--- | :--- | :--- |
| **IP Assignment** | Manually configured static IPv4 addresses (`192.168.XX.10`, `.20`) via Netplan YAML files on physical/virtual NICs. | Automatically managed IPAM (IP Address Management) assigning private IPs from bridge subnet (`172.18.0.0/16`). |
| **Name Resolution** | Static `/etc/hosts` file mapping hostnames (`api.lab.local`) to private IP addresses. | Embedded DNS server (`127.0.0.11:53`) dynamically resolving service names (`api`, `db`) via Docker Engine. |
| **Isolation & Firewalling**| Hypervisor-level kernel isolation with stateful packet filtering enforced by UFW/Netfilter rules on each VM. | Linux kernel namespaces (Network, PID, Mount, IPC) and cgroups; inter-container isolation within bridge. |
| **How Port is Exposed** | Application processes bind directly to host NICs (`0.0.0.0` or `192.168.XX.20:8000`) and opened in UFW. | Published via Docker Engine using host kernel `iptables` DNAT rules (e.g. `-p 443:443`); unmapped ports remain private. |
| **Start-up Time & Resources**| Heavy boot time (~30–60s); full Ubuntu kernel, systemd init, and memory reservation (1–2 GB) per VM. | Lightweight startup (~1–3s); shared host Linux kernel, minimal memory footprint (~50–150 MB per container). |

---

## 4. Theory & Written Answers

### Q1: Why can containers reach each other by name on a user-defined network, but not on the default bridge network?
**Answer:** On the legacy **default bridge network** (`bridge`), Docker disables automatic service discovery to maintain backward compatibility. Name resolution requires legacy container linking (`--link`) or hardcoded `/etc/hosts` entries. On any **user-defined network** (such as `lab-net`), Docker automatically activates an embedded DNS resolver at `127.0.0.11`. Container runtimes forward all hostname queries to this embedded resolver, which looks up container service names dynamically within the network scope.

### Q2: What does NAT (port publishing) do to a packet arriving on port 443 of the host?
**Answer:** When an incoming TCP SYN packet arrives at VM3's network adapter `enp0s8` destined for `192.168.XX.30:443`:
1. It traverses the Netfilter **`PREROUTING`** hook in the kernel `nat` table.
2. It hits the rule jumping to the `DOCKER` chain:
   ```
   DNAT tcp -- any any 0.0.0.0/0 0.0.0.0/0 tcp dpt:443 to:172.18.0.4:443
   ```
3. The kernel alters the IP header: the **Destination IP** is rewritten from `192.168.XX.30` to `172.18.0.4`.
4. The routing decision directs the packet across the `lab-net` bridge interface (`br-*`).
5. In the reverse direction (responses from container to client), the kernel automatically reverses the translation, rewriting the source IP from `172.18.0.4` back to `192.168.XX.30` so the client receives packets from the IP address it originally contacted.
