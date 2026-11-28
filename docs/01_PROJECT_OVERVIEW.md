# SHOPY — Project Overview and Architecture

**Course:** Data Communication and Computer Networks Lab  
**Institution:** Information Technology University (ITU), Punjab  
**Project:** 01 — Secure Full-Stack Web Application: Deployment, Network Analysis and Troubleshooting  
**Instructor:** Mr. Zeeshan Ali  

---

## 1. Executive Summary

SHOPY is an architectural luxury e-commerce platform adapted and restructured into an academic Computer Networks three-tier system under strict network segmentation, stateful firewall policies, cryptographic protections, and containerized virtualization.

The application has been decoupled into two independent tiers:
1. **Frontend Tier (VM1):** A compiled static single-page application built with Next.js / React, served directly by Nginx over TLS 1.2/1.3 without a Node.js runtime.
2. **Backend REST API Tier (VM2):** A standalone Express.js REST API operating on port 8000, enforcing JWT authentication via secure cookies, server-side role-based authorization, and AES-256-GCM authenticated encryption for sensitive client data.
3. **Database Tier (VM2):** PostgreSQL 16 bound strictly to `127.0.0.1:5432` with a dedicated database user.

A secondary deployment is implemented on **VM3** using Docker Engine, orchestrating three isolated services (`web`, `api`, `db`) within a user-defined bridge network (`lab-net`), publishing exclusively port `443:443` to the host.

---

## 2. Target Three-Tier Architecture

```
                                  Client / Administrator
                             [Windows Host: 192.168.XX.1]
                                          │
                                          │ HTTPS :443 (TLS 1.2/1.3)
                                          ▼
                         ┌─────────────────────────────────┐
                         │       VM1: Frontend Nginx       │
                         │    Hostname: <rollnoA>-web      │
                         │       IP: 192.168.XX.10         │
                         │                                 │
                         │  • Serves Static HTML/JS/CSS    │
                         │  • OpenSSL Self-Signed TLS      │
                         │  • Port 80 -> 443 Redirect (301)│
                         │  • Login Rate Limit (5r/m, B=3) │
                         │  • Reverse Proxy for /api/      │
                         └────────────────┬────────────────┘
                                          │
                                          │ HTTP :8000 (Private Lab Hop)
                                          │ Host: api.lab.local
                                          ▼
                         ┌─────────────────────────────────┐
                         │   VM2: Standalone API & DB      │
                         │    Hostname: <rollnoA>-api      │
                         │       IP: 192.168.XX.20         │
                         │                                 │
                         │  • Express REST API (:8000)     │
                         │  • JWT Signed Session Cookies   │
                         │  • Role-Based Access Control    │
                         │  • AES-256-GCM Field Encryption │
                         │  • Bcrypt Password Hashing      │
                         │  • PostgreSQL on 127.0.0.1:5432 │
                         └─────────────────────────────────┘
```

---

## 3. Technology Stack Comparison

| Component | Production Stack (Old) | Migrated CN Lab Stack (Retained & Secured) |
| :--- | :--- | :--- |
| **Frontend Framework** | Next.js 14 (Serverless / SSR) | Next.js 14 Static Export (`output: 'export'`) |
| **Frontend Server** | Vercel Edge Runtime | Nginx Stable (Debian / Ubuntu) |
| **Backend API** | Next.js API Routes (Serverless) | Standalone Express.js (Node.js 20 LTS) |
| **Database** | Supabase Cloud PostgreSQL | Local PostgreSQL 16 (127.0.0.1 binding only) |
| **Session & Auth** | Supabase Auth / Next Auth | Cryptographic JWT signed with HS256, HttpOnly/Secure/SameSite cookies |
| **Password Security** | Cloud Provider Hashing | Bcrypt (Cost Factor 12) |
| **Data Encryption** | Cloud Provider Encryption | AES-256-GCM Authenticated Cipher (Field-at-rest) |
| **Logistics / Courier** | PostEx API Cloud Webhooks | Local Simulated Dispatch & In-Memory Verification |
| **Rate Limiting** | Upstash Redis Cloud REST | Nginx `limit_req_zone` (5 req/min, burst 3 -> 429) |
| **Network Security** | Cloudflare Edge WAF | UFW Stateful Firewall (Default Deny Incoming) |
| **Containerization** | None (Cloud PaaS) | Docker Engine with `lab-net` User-Defined Bridge |

---

## 4. Repository Structure

```
d:\VS Code\CN PROJECT\
├── Backend/                       # Standalone Express REST API
│   ├── src/
│   │   ├── db/                    # PostgreSQL client, schema.sql, seed.ts
│   │   ├── routes/                # health, auth, inquiries, products, orders, admin
│   │   ├── security/              # crypto (AES-256-GCM), auth (JWT/bcrypt), middleware
│   │   ├── types/                 # Shared TypeScript interfaces
│   │   └── server.ts              # Express application entrypoint
│   ├── dist/                      # Compiled production JavaScript
│   ├── tests/                     # Automated test verification suite
│   ├── package.json
│   ├── tsconfig.json
│   ├── ecosystem.config.js        # PM2 process manager configuration
│   └── shopy-backend.service      # systemd service unit file
│
├── Frontend/                      # Decoupled Static Single-Page Application
│   ├── app/                       # Next.js App Router pages (55 static routes)
│   ├── components/                # Preserved SHOPY UI components & luxury design
│   ├── context/                   # AuthContext, CartContext, ToastContext
│   ├── lib/                       # Client utilities & REST API client (/api/v1/)
│   ├── public/                    # Luxury photography, icons, fonts, manifest
│   ├── out/                       # Compiled static export (served by Nginx)
│   ├── next.config.mjs            # Configured with output: 'export'
│   └── package.json
│
├── deployment/
│   ├── vm/                        # Virtual Machine Deployment Scripts & Configs
│   │   ├── nginx-vm1.conf         # Nginx TLS + reverse proxy + rate limiter
│   │   ├── netplan-vm1.yaml       # Static IP netplan for VM1
│   │   ├── netplan-vm2.yaml       # Static IP netplan for VM2
│   │   ├── netplan-vm3.yaml       # Static IP netplan for VM3
│   │   ├── ufw-vm1.sh             # Stateful firewall rules for VM1
│   │   ├── ufw-vm2.sh             # Stateful firewall rules for VM2
│   │   ├── generate-certs.sh      # OpenSSL self-signed certificate script
│   │   ├── setup-vm1.sh           # End-to-end VM1 provisioning script
│   │   └── setup-vm2.sh           # End-to-end VM2 provisioning script
│   └── docker/                    # Part 5 Docker Engine Deployment
│       ├── docker-compose.yml     # 3 services (web, api, db) on lab-net
│       ├── Dockerfile.web         # Nginx container image
│       ├── Dockerfile.api         # Backend standalone image
│       ├── nginx-docker.conf      # Container Nginx configuration
│       ├── init-db.sh             # DB container initialization script
│       └── seed.sql               # DB container seed dataset
│
├── docs/                          # Comprehensive Lab Documentation & Guides
│   ├── 01_PROJECT_OVERVIEW.md
│   ├── 02_LOCAL_WSL_SETUP.md
│   ├── 03_NETWORKING_PLAN.md
│   ├── 04_VM_DEPLOYMENT_GUIDE.md
│   ├── 05_HTTPS_TLS_RATE_LIMITING.md
│   ├── 06_FIREWALL_UFW_VERIFICATION.md
│   ├── 07_DOCKER_CONTAINER_DEPLOYMENT.md
│   ├── 08_BREAK_AND_FIX_GUIDE.md
│   ├── 09_NETWORK_ANALYSIS_AND_VIVA.md
│   └── 10_SUBMISSION_CHECKLIST.md
│
├── .gitignore                     # Security-hardened git exclusion rules
└── README.md                      # Primary project documentation
```
