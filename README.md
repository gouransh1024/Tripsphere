# TripSphere — Travel Search, Hotel Inventory & Reservation Platform

> **Orion LMS Project 11** • Full-stack, multi-service hospitality search, inventory management, and reservation platform designed with a warm luxury **Espresso Brown (`#2E1F18`), Olive Green (`#4F5D3A`), Obsidian Black (`#161412`), and Warm Sand (`#F7F4EE`)** editorial UI.

---

## Table of Contents
1. [Project Aim & Problem Solved](#project-aim--problem-solved)
2. [Architecture Overview](#architecture-overview)
3. [Technology Stack](#technology-stack)
4. [Core Modules & Features](#core-modules--features)
5. [Repository Structure](#repository-structure)
6. [Demo Accounts & Promo Codes](#demo-accounts--promo-codes)
7. [Quick Start (Local Development)](#quick-start-local-development)
8. [Running Automated Tests](#running-automated-tests)
9. [Docker Compose Deployment](#docker-compose-deployment)
10. [API Highlights & Documentation](#api-highlights--documentation)
11. [Assessment Coverage (01–15)](#assessment-coverage-0115)
12. [Known Limitations & Honest Disclosure](#known-limitations--honest-disclosure)

---

## Project Aim & Problem Solved

**TripSphere** solves the real-world failure modes common in travel and hotel reservation systems:
- **Double Bookings:** Prevented via atomic, date-based inventory holds (`[check_in, check_out)` half-open intervals) and deterministic lock ordering (`SELECT ... FOR UPDATE` in PostgreSQL; `AsyncMutex` in zero-infra local mode).
- **Stale / Locked Inventory:** Abandoned checkouts are automatically reclaimed by a TTL hold-expiry sweeper (`15-minute` hold window).
- **Phantom Confirmed Bookings & Duplicate Charges:** Reservations remain `PENDING_PAYMENT` until an **HMAC-SHA256 verified** webhook callback confirms payment; duplicate callbacks are safely deduplicated via `provider_event_id`.
- **Floating-Point Pricing Errors:** Seasonal rates, occupancy surcharges, multi-night/promo discounts, regional taxes, and cancellation fees use Python `Decimal` arithmetic (`ROUND_HALF_UP`).
- **Weak Authorization & Data Leakage:** Strict server-side RBAC and resource-level ownership checks isolate traveler bookings and property-manager inventory.

---

## Architecture Overview

```text
Traveler / Staff Browser
        │
        ▼
Next.js 15 App Router (apps/web :3000)
        │  REST / JSON + Bearer JWT
        ▼
Express.js Booking API (services/api :4000)
   ├──► FastAPI Pricing & Search Engine (services/python-engine :8000)
   ├──► PostgreSQL 16 (System of Record — database/migrations/)
   ├──► Redis 7 (Cache, Locks, Background Jobs)
   └──► Sandbox Adapters (HMAC Payments, Email Outbox, Geocoding)
```

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, TanStack Query, Zod, Lucide Icons |
| **Core Backend** | Node.js 22, Express, TypeScript, Helmet, CORS, Express Rate Limit, `jsonwebtoken`, `scrypt` |
| **Python Engine** | Python 3.13, FastAPI, Pydantic v2, `Decimal`, Uvicorn |
| **Database & Cache** | PostgreSQL 16 (DDL migrations, CHECK/UNIQUE/FK constraints, indexes, triggers), Redis 7 |
| **Testing** | `pytest`, `TestClient`/`HTTPX`, Vitest, Supertest |
| **DevOps & Docs** | Docker, Docker Compose, GitHub Actions CI/CD, OpenAPI 3.1, Postman Collection, ReportLab PDFs |

---

## Core Modules & Features

1. **Explore & Destination Search (`/`)** — Search by destination, dates, and guest count; filter by property type (`villa`, `boutique`, `hotel`, `lodge`); sort by recommended rank, price, or rating; quick-access module hub.
2. **Property Detail & Room Selection (`/properties/[id]`)** — Gallery, amenities, cancellation policy, room comparison, rate plans (`FLEX`, `BNB`, `NONREF`), live `Decimal` pricing breakdown, promo codes, and atomic **Hold Room & Checkout**.
3. **Checkout & Sandbox Payment (`/checkout`)** — Live 15-minute hold countdown timer, Zod-validated guest details, and interactive **Approve Payment (Succeed)** / **Simulate Card Decline** controls.
4. **Traveler Itineraries (`/itineraries`)** — Booking history, status badges, receipt totals, policy-aware **Cancel & Refund**, and delivered notification inbox.
5. **Property Manager Portal (`/manager`)** — KPI cards (properties, confirmed bookings, active holds, revenue), date-based room inventory adjuster (`totalUnits` & stop-sell toggle), reservations table, and immutable audit log.
6. **Auth & Role-Based Access (`/login`)** — Registration & login with `scrypt` hashing, rotating/revocable JWT refresh tokens, and quick-fill demo role pills.

---

## Repository Structure

```text
Tripsphere/
├── apps/web/                     # Next.js 15 responsive frontend (brown/olive/obsidian)
├── services/api/                 # Node.js + Express booking API + Vitest/Supertest suite
├── services/python-engine/       # FastAPI Decimal pricing, search ranking & pytest suite
├── database/
│   ├── migrations/               # 001_init_schema.sql, 002_indexes_and_constraints.sql
│   └── seeds/                    # 001_seed_data.sql
├── docs/
│   ├── TripSphere_Architecture_Design.pdf
│   ├── TripSphere_Functionalities_and_Workflow.pdf
│   ├── openapi.yaml
│   ├── TripSphere.postman_collection.json
│   └── INCIDENT_PLAYBOOK_AND_RCA.md
├── scripts/generate_pdfs.py      # ReportLab PDF generator
├── .github/workflows/ci.yml      # GitHub Actions CI/CD workflow
├── docker-compose.yml            # Full multi-container stack
├── .env.example                  # Safe placeholder environment variables
└── README.md
```

---

## Demo Accounts & Promo Codes

| Role | Email | Password |
|---|---|---|
| Traveler | `traveler@tripsphere.demo` | `Traveler123!` |
| Traveler 2 | `maya@tripsphere.demo` | `Traveler123!` |
| Property Manager | `manager@tripsphere.demo` | `Manager123!` |
| Support Agent | `support@tripsphere.demo` | `Support123!` |
| Platform Admin | `admin@tripsphere.demo` | `Admin123!` |

**Promo Codes:** `OLIVE10` (10% off), `TRIPSAVE15` (15% off), `EARLYBIRD5` (5% off).

---

## Quick Start (Local Development)

### 1. Python Pricing & Search Engine (`:8000`)
```bash
cd services/python-engine
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
Interactive Swagger docs: `http://localhost:8000/docs`

### 2. Express Booking API (`:4000`)
```bash
cd services/api
npm install
npm run dev
```
Health: `http://localhost:4000/health` • Metrics: `http://localhost:4000/metrics`

### 3. Next.js Frontend (`:3000`)
```bash
cd apps/web
npm install
npm run dev
```
Open **`http://localhost:3000`**.

---

## Running Automated Tests

```bash
# Python FastAPI engine tests (6 tests: pricing, policies, ranking, analytics, benchmark)
cd services/python-engine && pytest -v

# Express API build + test suite (8 tests: concurrency race, expiry, HMAC webhooks, RBAC, refunds)
cd services/api && npm run build && npm test

# Next.js production build verification
cd apps/web && npm run build
```

---

## Docker Compose Deployment

```bash
cp .env.example .env
# Update secrets in .env before running in staging/production
docker compose up --build
```

Services include health checks, internal bridge networking, and persistent named volumes (`pgdata`, `redisdata`).

---

## API Highlights & Documentation

- OpenAPI 3.1 contract: [`docs/openapi.yaml`](docs/openapi.yaml)
- Postman collection: [`docs/TripSphere.postman_collection.json`](docs/TripSphere.postman_collection.json)
- Architecture Design PDF: [`docs/TripSphere_Architecture_Design.pdf`](docs/TripSphere_Architecture_Design.pdf)
- Functionalities & Workflow PDF: [`docs/TripSphere_Functionalities_and_Workflow.pdf`](docs/TripSphere_Functionalities_and_Workflow.pdf)
- Incident Simulation & RCA Playbook: [`docs/INCIDENT_PLAYBOOK_AND_RCA.md`](docs/INCIDENT_PLAYBOOK_AND_RCA.md)

---

## Assessment Coverage (01–15)

| # | Assessment | Delivered In |
|---|---|---|
| 01 | Travel Frontend | `apps/web/` (6 routes, responsive high-contrast UI) |
| 02 | Booking Backend APIs | `services/api/src/app.ts` (`/api/v1`) |
| 03 | Reservation Database | `database/migrations/` + `database/seeds/` |
| 04 | Booking Security | `scrypt`, JWT rotation, RBAC, HMAC webhooks |
| 05 | Python Pricing Engine | `services/python-engine/app/pricing.py` |
| 06 | FastAPI Search / Analytics | `services/python-engine/app/search_analytics.py` |
| 07 | Consistency Engine | `services/api/src/services/reservationEngine.ts` |
| 08 | Travel Integrations | Payment sandbox, webhook HMAC, notification outbox |
| 09 | Docker Travel Stack | `docker-compose.yml` + 3 service `Dockerfile`s |
| 10 | Git Collaboration | Semantic commit history + `v1.0.0` release tag |
| 11 | Travel CI/CD | `.github/workflows/ci.yml` |
| 12 | Reservation Testing | `services/python-engine/tests/` + `services/api/tests/` |
| 13 | API Documentation | `docs/openapi.yaml` + Postman collection |
| 14 | Production Deployment | Compose, `.env.example`, private DB network guide |
| 15 | Incident Simulation | `docs/INCIDENT_PLAYBOOK_AND_RCA.md` + regression tests |

---

## Known Limitations & Honest Disclosure

- Local zero-infrastructure runs use `DATA_STORE_MODE=memory` backed by an `AsyncMutex`-serialized repository enforcing the exact same invariants as the PostgreSQL schema in `database/migrations/`.
- Payments, email notifications, and geocoding operate in safe sandbox/mock modes using synthetic data only. No real card data or personal information is stored or processed.
