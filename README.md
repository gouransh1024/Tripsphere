# TripSphere — Travel Search, Hotel Inventory & Reservation Platform

> **Project 11 (Orion LMS)** — Full-stack, multi-service hospitality booking platform styled in a warm luxury **Espresso Brown, Olive Green & Obsidian Black** editorial palette.

## Architecture Overview
- **Frontend (`apps/web`, port 3000):** Next.js 15 App Router, React 19, TypeScript, Tailwind CSS, TanStack Query, Zod.
- **Core Booking API (`services/api`, port 4000):** Node.js 22, Express, TypeScript, JWT access/refresh rotation, RBAC, atomic hold/reservation engine, HMAC-SHA256 webhooks, Prometheus `/metrics`.
- **Pricing & Search Engine (`services/python-engine`, port 8000):** Python 3.13, FastAPI, Pydantic v2, `Decimal` precision pricing & cancellation engine, weighted search ranking, destination analytics.
- **Database (`database/`):** PostgreSQL 16 migrations (`001_init_schema.sql`, `002_indexes_and_constraints.sql`) and seed templates.

## Synthetic Demo Accounts
| Role | Email | Password |
|---|---|---|
| Traveler | `traveler@tripsphere.demo` | `Traveler123!` |
| Traveler 2 | `maya@tripsphere.demo` | `Traveler123!` |
| Property Manager | `manager@tripsphere.demo` | `Manager123!` |
| Support Agent | `support@tripsphere.demo` | `Support123!` |
| Admin | `admin@tripsphere.demo` | `Admin123!` |

Promo codes supported by the pricing engine: `OLIVE10` (10% off), `TRIPSAVE15` (15% off), `EARLYBIRD5` (5% off).

## Quick Start (Local Development)

### 1. Python Pricing & Search Engine
```bash
cd services/python-engine
uvicorn app.main:app --reload --port 8000
```

### 2. Express Booking API
```bash
cd services/api
npm install
npm run dev
```

### 3. Next.js Frontend
```bash
cd apps/web
npm install
npm run dev
```

Open **http://localhost:3000**.

## Running Automated Tests
```bash
# Python FastAPI Engine (pytest)
cd services/python-engine && pytest -v

# Express Booking API (Vitest + Supertest: concurrency, RBAC, holds, webhooks, refunds)
cd services/api && npm test

# Next.js Production Build Check
cd apps/web && npm run build
```

## Docker Compose (Full Stack with PostgreSQL & Redis)
```bash
cp .env.example .env
docker compose up --build
```

## Documentation Deliverables
- [docs/TripSphere_Architecture_Design.pdf](docs/TripSphere_Architecture_Design.pdf)
- [docs/TripSphere_Functionalities_and_Workflow.pdf](docs/TripSphere_Functionalities_and_Workflow.pdf)
- [docs/openapi.yaml](docs/openapi.yaml)
- [docs/TripSphere.postman_collection.json](docs/TripSphere.postman_collection.json)
- [docs/INCIDENT_PLAYBOOK_AND_RCA.md](docs/INCIDENT_PLAYBOOK_AND_RCA.md)

## Known Limitations & Honest Disclosure
- Local zero-infrastructure execution uses `DATA_STORE_MODE=memory` backed by an `AsyncMutex`-serialized repository enforcing the exact same invariants as the PostgreSQL schema in `database/migrations/`.
- Payment, email notifications, and geocoding run in sandbox/mock mode with HMAC-SHA256 webhook verification; no real financial credentials or personal data are used.
