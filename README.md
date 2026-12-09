# CN Lab Project — Secure Multi-VM & Containerized Full-Stack Deployment (BSCS25059, BSCS25065)

## Architecture Overview (192.168.59.0/24)
- VM1 (bscs25059-web — 192.168.59.10): Nginx reverse proxy (HTTPS/TLS 1.2 & 1.3, HTTP->HTTPS redirect, 5r/m login rate limiting) + React SPA.
- VM2 (bscs25059-api — 192.168.59.20): FastAPI REST API (uvicorn on 192.168.59.20:8000) + MySQL 8 (127.0.0.1:3306), HttpOnly/Secure JWT cookies, bcrypt hashing, and AES-256-GCM field encryption.
- VM3 (bscs25059-docker — 192.168.59.30): Docker Compose 3-container full-stack deployment (web, api, db) on isolated bridge network lab-net.

## Repository Contents
- backend/ — FastAPI application (main.py), requirements.txt, and .env.example
- frontend/ — React + TypeScript SPA (src/App.tsx, package.json, index.html)
- nginx/ — Nginx reverse proxy, TLS termination, and rate-limiting config (lab.conf)
- systemd/ — Backend service unit file (lab-api.service)
- firewall/ — UFW stateful firewall rules for VM1 and VM2
- docker/ — Docker Compose multi-container stack (docker-compose.yml, Dockerfile, nginx.conf, index.html)
- docs/ — Phase 6 break-and-fix root cause analysis (break-and-fix.txt)
