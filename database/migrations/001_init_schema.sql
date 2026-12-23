-- ============================================================================
-- TripSphere Migration 001: Core Reservation Schema (PostgreSQL 16)
-- Authoritative owner: services/api
-- Monetary amounts: NUMERIC(12, 2) with explicit ISO 4217 currency code
-- Dates: Property-local DATE using half-open [check_in, check_out) intervals
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "btree_gist";

-- Enumerations
CREATE TYPE user_role AS ENUM ('traveler', 'property_manager', 'support_agent', 'admin');
CREATE TYPE hold_status AS ENUM ('ACTIVE', 'CONVERTED', 'EXPIRED', 'RELEASED');
CREATE TYPE reservation_status AS ENUM (
    'PENDING_PAYMENT',
    'CONFIRMED',
    'PAYMENT_FAILED',
    'CANCELLED',
    'REFUNDED',
    'CHECKED_IN',
    'COMPLETED'
);
CREATE TYPE payment_status AS ENUM ('INITIATED', 'SUCCEEDED', 'FAILED', 'REFUND_PENDING', 'REFUNDED');
CREATE TYPE refund_status AS ENUM ('PENDING', 'PROCESSED', 'FAILED');
CREATE TYPE notification_status AS ENUM ('QUEUED', 'SENT', 'FAILED', 'DEAD_LETTER');

-- Users & Auth
CREATE TABLE users (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email           TEXT NOT NULL UNIQUE,
    full_name       TEXT NOT NULL,
    phone           TEXT,
    password_hash   TEXT NOT NULL,
    role            user_role NOT NULL DEFAULT 'traveler',
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE refresh_tokens (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_jti       TEXT NOT NULL UNIQUE,
    expires_at      TIMESTAMPTZ NOT NULL,
    revoked_at      TIMESTAMPTZ,
    replaced_by_jti TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Cancellation Policies
CREATE TABLE cancellation_policies (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code                    TEXT NOT NULL UNIQUE,
    name                    TEXT NOT NULL,
    description             TEXT NOT NULL,
    free_cancel_hours_before INTEGER NOT NULL CHECK (free_cancel_hours_before >= 0),
    late_fee_percent        NUMERIC(5, 2) NOT NULL CHECK (late_fee_percent >= 0 AND late_fee_percent <= 100),
    no_show_fee_percent     NUMERIC(5, 2) NOT NULL CHECK (no_show_fee_percent >= 0 AND no_show_fee_percent <= 100),
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Properties (Hotels, Boutique Estates, Villas)
CREATE TABLE properties (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    manager_id              UUID NOT NULL REFERENCES users(id),
    slug                    TEXT NOT NULL UNIQUE,
    name                    TEXT NOT NULL,
    destination             TEXT NOT NULL,
    city                    TEXT NOT NULL,
    country                 TEXT NOT NULL,
    address                 TEXT NOT NULL,
    timezone                TEXT NOT NULL DEFAULT 'UTC',
    latitude                NUMERIC(9, 6),
    longitude               NUMERIC(9, 6),
    star_rating             NUMERIC(2, 1) NOT NULL CHECK (star_rating >= 1 AND star_rating <= 5),
    review_score            NUMERIC(3, 2) NOT NULL DEFAULT 0 CHECK (review_score >= 0 AND review_score <= 5),
    review_count            INTEGER NOT NULL DEFAULT 0 CHECK (review_count >= 0),
    description             TEXT NOT NULL,
    amenities               TEXT[] NOT NULL DEFAULT '{}',
    image_urls              TEXT[] NOT NULL DEFAULT '{}',
    property_type           TEXT NOT NULL DEFAULT 'hotel',
    cancellation_policy_id  UUID NOT NULL REFERENCES cancellation_policies(id),
    is_published            BOOLEAN NOT NULL DEFAULT TRUE,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Room Types
CREATE TABLE room_types (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id     UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    code            TEXT NOT NULL,
    name            TEXT NOT NULL,
    description     TEXT NOT NULL,
    bed_type        TEXT NOT NULL,
    area_sqm        INTEGER NOT NULL CHECK (area_sqm > 0),
    max_occupancy   INTEGER NOT NULL CHECK (max_occupancy > 0),
    total_units     INTEGER NOT NULL CHECK (total_units > 0),
    base_price      NUMERIC(12, 2) NOT NULL CHECK (base_price > 0),
    currency        CHAR(3) NOT NULL DEFAULT 'USD',
    amenities       TEXT[] NOT NULL DEFAULT '{}',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (property_id, code)
);

-- Rate Plans (e.g., Standard Flexible, Bed & Breakfast, Non-Refundable Early Bird)
CREATE TABLE rate_plans (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_type_id        UUID NOT NULL REFERENCES room_types(id) ON DELETE CASCADE,
    code                TEXT NOT NULL,
    name                TEXT NOT NULL,
    multiplier          NUMERIC(5, 3) NOT NULL DEFAULT 1.000 CHECK (multiplier > 0),
    includes_breakfast  BOOLEAN NOT NULL DEFAULT FALSE,
    is_refundable       BOOLEAN NOT NULL DEFAULT TRUE,
    discount_percent    NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (discount_percent >= 0 AND discount_percent <= 50),
    min_nights          INTEGER NOT NULL DEFAULT 1 CHECK (min_nights >= 1),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (room_type_id, code)
);

-- Date-based Inventory Ledger (Critical Concurrency Table)
CREATE TABLE room_inventory (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_type_id    UUID NOT NULL REFERENCES room_types(id) ON DELETE CASCADE,
    inventory_date  DATE NOT NULL,
    total_units     INTEGER NOT NULL CHECK (total_units >= 0),
    available_units INTEGER NOT NULL CHECK (available_units >= 0),
    held_units      INTEGER NOT NULL CHECK (held_units >= 0),
    reserved_units  INTEGER NOT NULL CHECK (reserved_units >= 0),
    is_closed       BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (room_type_id, inventory_date),
    CONSTRAINT chk_inventory_conservation
        CHECK (available_units + held_units + reserved_units = total_units)
);

-- Inventory Holds (TTL-bounded temporary locks before payment completion)
CREATE TABLE inventory_holds (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id),
    property_id     UUID NOT NULL REFERENCES properties(id),
    room_type_id    UUID NOT NULL REFERENCES room_types(id),
    rate_plan_id    UUID NOT NULL REFERENCES rate_plans(id),
    check_in        DATE NOT NULL,
    check_out       DATE NOT NULL,
    rooms_count     INTEGER NOT NULL CHECK (rooms_count > 0),
    guests_count    INTEGER NOT NULL CHECK (guests_count > 0),
    status          hold_status NOT NULL DEFAULT 'ACTIVE',
    expires_at      TIMESTAMPTZ NOT NULL,
    idempotency_key TEXT UNIQUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_hold_dates CHECK (check_out > check_in)
);

-- Reservations (Confirmed or Pending-Payment Booking Record)
CREATE TABLE reservations (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_reference   TEXT NOT NULL UNIQUE,
    hold_id             UUID REFERENCES inventory_holds(id),
    user_id             UUID NOT NULL REFERENCES users(id),
    property_id         UUID NOT NULL REFERENCES properties(id),
    room_type_id        UUID NOT NULL REFERENCES room_types(id),
    rate_plan_id        UUID NOT NULL REFERENCES rate_plans(id),
    check_in            DATE NOT NULL,
    check_out           DATE NOT NULL,
    nights              INTEGER NOT NULL CHECK (nights > 0),
    rooms_count         INTEGER NOT NULL CHECK (rooms_count > 0),
    guests_count        INTEGER NOT NULL CHECK (guests_count > 0),
    currency            CHAR(3) NOT NULL DEFAULT 'USD',
    subtotal_amount     NUMERIC(12, 2) NOT NULL CHECK (subtotal_amount >= 0),
    discount_amount     NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
    tax_amount          NUMERIC(12, 2) NOT NULL CHECK (tax_amount >= 0),
    total_amount        NUMERIC(12, 2) NOT NULL CHECK (total_amount >= 0),
    cancellation_fee    NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (cancellation_fee >= 0),
    refund_amount       NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (refund_amount >= 0),
    status              reservation_status NOT NULL DEFAULT 'PENDING_PAYMENT',
    special_requests    TEXT,
    idempotency_key     TEXT UNIQUE,
    cancelled_at        TIMESTAMPTZ,
    cancellation_reason TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_reservation_dates CHECK (check_out > check_in),
    CONSTRAINT chk_reservation_total CHECK (total_amount = subtotal_amount - discount_amount + tax_amount)
);

-- Guests attached to a Reservation
CREATE TABLE reservation_guests (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reservation_id  UUID NOT NULL REFERENCES reservations(id) ON DELETE CASCADE,
    full_name       TEXT NOT NULL,
    email           TEXT,
    is_primary      BOOLEAN NOT NULL DEFAULT FALSE,
    age_category    TEXT NOT NULL DEFAULT 'adult' CHECK (age_category IN ('adult', 'child')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Payments & References (No raw card data ever stored)
CREATE TABLE payments (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reservation_id      UUID NOT NULL REFERENCES reservations(id),
    provider            TEXT NOT NULL DEFAULT 'sandbox',
    provider_intent_id  TEXT NOT NULL UNIQUE,
    amount              NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
    currency            CHAR(3) NOT NULL DEFAULT 'USD',
    status              payment_status NOT NULL DEFAULT 'INITIATED',
    failure_reason      TEXT,
    idempotency_key     TEXT UNIQUE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Refunds
CREATE TABLE refunds (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_id          UUID NOT NULL REFERENCES payments(id),
    reservation_id      UUID NOT NULL REFERENCES reservations(id),
    provider_refund_id  TEXT UNIQUE,
    amount              NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
    currency            CHAR(3) NOT NULL DEFAULT 'USD',
    reason              TEXT NOT NULL,
    status              refund_status NOT NULL DEFAULT 'PENDING',
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Webhook Event Log (Duplicate callback protection)
CREATE TABLE webhook_events (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider            TEXT NOT NULL,
    provider_event_id   TEXT NOT NULL UNIQUE,
    event_type          TEXT NOT NULL,
    payload_sha256      TEXT NOT NULL,
    signature_valid     BOOLEAN NOT NULL,
    processed_at        TIMESTAMPTZ,
    processing_error    TEXT,
    received_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Notifications Outbox (Retry-safe email/alert queue)
CREATE TABLE notifications (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id),
    reservation_id  UUID REFERENCES reservations(id),
    channel         TEXT NOT NULL DEFAULT 'email',
    template        TEXT NOT NULL,
    subject         TEXT NOT NULL,
    body_preview    TEXT NOT NULL,
    status          notification_status NOT NULL DEFAULT 'QUEUED',
    attempts        INTEGER NOT NULL DEFAULT 0,
    last_error      TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    sent_at         TIMESTAMPTZ
);

-- Immutable Audit Log
CREATE TABLE audit_logs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_user_id   UUID REFERENCES users(id),
    entity_type     TEXT NOT NULL,
    entity_id       UUID NOT NULL,
    action          TEXT NOT NULL,
    request_id      TEXT,
    metadata        JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
