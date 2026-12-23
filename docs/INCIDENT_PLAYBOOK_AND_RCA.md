# TripSphere — Incident Simulation Playbook & RCA (Assessment 15)

| Incident ID | Scenario | Root Cause Pattern | Mitigation & Automated Fix | Regression Test |
|---|---|---|---|---|
| INC-01 | Double booking on last room | Unsynchronized read-modify-write across overlapping `[check_in, check_out)` dates | Deterministic ascending lock ordering (`SELECT ... FOR UPDATE` in PostgreSQL; `AsyncMutex` in memory adapter) + `CHECK (available + held + reserved = total)` | `api.test.ts`: 5 concurrent requests for 1-unit `rt-kyoto-pavilion` → 1×`201`, 4×`409` |
| INC-02 | Stale held inventory after abandoned checkout | Missing TTL sweep on `ACTIVE` holds | Automatic `sweepExpiredHolds()` worker every 30s + pre-hold sweep + `POST /api/v1/holds/sweep-expired` | `api.test.ts`: backdated hold swept → `availableUnits` restored to `1` |
| INC-03 | Payment mismatch / phantom confirmed booking | Booking marked `CONFIRMED` before verified callback | Reservation stays `PENDING_PAYMENT` until HMAC-SHA256 verified `payment.succeeded`; failure marks `PAYMENT_FAILED` and releases hold | `api.test.ts`: failed sandbox payment → `PAYMENT_FAILED`, `reservedUnits === 0` |
| INC-04 | Duplicate webhook callback double-charging / double-transitioning | No event deduplication | `webhook_events` ledger keyed by unique `provider_event_id` returns `200 { duplicate: true }` idempotently | `api.test.ts`: replaying `evt_unique_1001` ignored cleanly |
| INC-05 | Cancellation failure & refund mismatch | Floating-point math or wrong policy window | Python `Decimal` + `ROUND_HALF_UP` policy evaluator with property-local check-in anchor and local fallback | `test_engine.py`: `FLEX_48`, `MOD_72`, `STRICT_NONREF` + `api.test.ts` cancel test |
| INC-06 | Python Pricing Engine outage | Tight synchronous coupling without timeout | `AbortController` timeout (`3000ms`) + deterministic local fallback so checkout degrades gracefully | `pricingClient.ts`: verified fallback when engine unreachable |

## Production Recovery Commands
- Sweep stuck holds: `POST /api/v1/holds/sweep-expired`
- Inspect Prometheus metrics: `GET /metrics`
- Inspect correlation trace: filter structured JSON logs by `x-request-id`
- Verify readiness: `GET /ready`
