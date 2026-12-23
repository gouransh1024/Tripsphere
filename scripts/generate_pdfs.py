"""Generate TripSphere Architecture Design & Functionalities/Workflow PDFs.

Palette: Espresso Brown (#2E1F18), Olive Green (#4F5D3A), Obsidian Black (#161412),
Walnut Umber (#6B4A35), Warm Sand (#F7F4EE), Sage Tint (#E8ECE0).
"""
from __future__ import annotations

from pathlib import Path
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
    PageBreak,
    HRFlowable,
)
from reportlab.graphics.shapes import Drawing, Rect, String, Line, Polygon

OBSIDIAN = colors.HexColor("#161412")
ESPRESSO = colors.HexColor("#2E1F18")
UMBER = colors.HexColor("#6B4A35")
OLIVE = colors.HexColor("#4F5D3A")
OLIVE_DEEP = colors.HexColor("#394429")
OLIVE_TINT = colors.HexColor("#E8ECE0")
SAND = colors.HexColor("#F7F4EE")
SAND_WARM = colors.HexColor("#EFE9DE")
BORDER = colors.HexColor("#DDD5C7")
TEXT_MUTED = colors.HexColor("#5C5048")

OUT_DIR = Path(__file__).resolve().parent.parent / "docs"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def build_styles():
    base = getSampleStyleSheet()
    return {
        "kicker": ParagraphStyle(
            "Kicker", parent=base["Normal"], fontName="Helvetica-Bold",
            fontSize=8.5, textColor=OLIVE, spaceAfter=4, leading=11,
        ),
        "title": ParagraphStyle(
            "Title", parent=base["Title"], fontName="Times-Bold",
            fontSize=24, textColor=SAND, leading=28, alignment=0, spaceAfter=6,
        ),
        "subtitle": ParagraphStyle(
            "Subtitle", parent=base["Normal"], fontName="Helvetica",
            fontSize=10.5, textColor=colors.HexColor("#E6DDD0"), leading=14,
        ),
        "h2": ParagraphStyle(
            "H2", parent=base["Heading2"], fontName="Times-Bold",
            fontSize=14.5, textColor=ESPRESSO, spaceBefore=14, spaceAfter=6, leading=18,
        ),
        "h3": ParagraphStyle(
            "H3", parent=base["Heading3"], fontName="Helvetica-Bold",
            fontSize=10.5, textColor=OLIVE_DEEP, spaceBefore=8, spaceAfter=3,
        ),
        "body": ParagraphStyle(
            "Body", parent=base["Normal"], fontName="Helvetica",
            fontSize=9.2, textColor=OBSIDIAN, leading=13.5, spaceAfter=5,
        ),
        "small": ParagraphStyle(
            "Small", parent=base["Normal"], fontName="Helvetica",
            fontSize=8, textColor=TEXT_MUTED, leading=11,
        ),
        "th": ParagraphStyle(
            "TH", parent=base["Normal"], fontName="Helvetica-Bold",
            fontSize=8.2, textColor=SAND, leading=10.5,
        ),
        "td": ParagraphStyle(
            "TD", parent=base["Normal"], fontName="Helvetica",
            fontSize=8.1, textColor=OBSIDIAN, leading=10.8,
        ),
    }


def make_banner(st, kicker: str, title: str, subtitle: str):
    tbl = Table(
        [[Paragraph(kicker.upper(), ParagraphStyle("BK", fontName="Helvetica-Bold", fontSize=8, textColor=colors.HexColor("#D6DEC9"), spaceAfter=4))],
         [Paragraph(title, st["title"])],
         [Paragraph(subtitle, st["subtitle"])]],
        colWidths=[7.1 * inch],
    )
    tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), ESPRESSO),
        ("LINEBELOW", (0, -1), (-1, -1), 4, OLIVE),
        ("LEFTPADDING", (0, 0), (-1, -1), 18),
        ("RIGHTPADDING", (0, 0), (-1, -1), 18),
        ("TOPPADDING", (0, 0), (0, 0), 16),
        ("BOTTOMPADDING", (0, -1), (-1, -1), 16),
    ]))
    return tbl


def make_table(st, headers: list[str], rows: list[list[str]], col_widths: list[float]):
    data = [[Paragraph(h, st["th"]) for h in headers]]
    for r in rows:
        data.append([Paragraph(c, st["td"]) for c in r])
    t = Table(data, colWidths=col_widths, repeatRows=1)
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), OBSIDIAN),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, SAND]),
        ("GRID", (0, 0), (-1, -1), 0.45, BORDER),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 7),
        ("RIGHTPADDING", (0, 0), (-1, -1), 7),
        ("TOPPADDING", (0, 0), (-1, -1), 5.5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5.5),
    ]))
    return t


def draw_architecture_diagram() -> Drawing:
    d = Drawing(510, 195)
    # Background card
    d.add(Rect(0, 0, 510, 195, fillColor=SAND, strokeColor=BORDER, strokeWidth=1, rx=8, ry=8))

    def box(x, y, w, h, title, sub, fill, fg=SAND):
        d.add(Rect(x, y, w, h, fillColor=fill, strokeColor=OBSIDIAN, strokeWidth=0.6, rx=5, ry=5))
        d.add(String(x + w / 2, y + h / 2 + 4, title, textAnchor="middle",
                     fontName="Helvetica-Bold", fontSize=8.5, fillColor=fg))
        d.add(String(x + w / 2, y + h / 2 - 8, sub, textAnchor="middle",
                     fontName="Helvetica", fontSize=6.8, fillColor=fg))

    def arrow(x1, y1, x2, y2):
        d.add(Line(x1, y1, x2, y2, strokeColor=UMBER, strokeWidth=1.2))
        if abs(x2 - x1) >= abs(y2 - y1):
            sgn = 1 if x2 > x1 else -1
            d.add(Polygon([x2, y2, x2 - 5 * sgn, y2 + 3, x2 - 5 * sgn, y2 - 3], fillColor=UMBER, strokeColor=UMBER))
        else:
            sgn = 1 if y2 > y1 else -1
            d.add(Polygon([x2, y2, x2 - 3, y2 - 5 * sgn, x2 + 3, y2 - 5 * sgn], fillColor=UMBER, strokeColor=UMBER))

    box(16, 120, 96, 48, "Browser / Client", "Traveler & Staff", OBSIDIAN)
    box(142, 120, 108, 48, "Next.js 15 Web", "App Router (:3000)", ESPRESSO)
    box(282, 120, 110, 48, "Express.js API", "REST + RBAC (:4000)", OLIVE)
    box(418, 120, 78, 48, "FastAPI Engine", "Pricing/Rank :8000", UMBER)

    box(160, 26, 112, 48, "PostgreSQL 16", "System of Record", ESPRESSO)
    box(292, 26, 98, 48, "Redis 7", "Cache / Locks / Jobs", OLIVE_DEEP)
    box(406, 26, 90, 48, "Webhook & Email", "HMAC Sandbox", OBSIDIAN)

    arrow(112, 144, 142, 144)
    arrow(250, 144, 282, 144)
    arrow(392, 144, 418, 144)
    arrow(315, 120, 225, 74)
    arrow(338, 120, 340, 74)
    arrow(368, 120, 445, 74)

    d.add(String(255, 8, "Figure 1: TripSphere Bounded Multi-Service System Architecture",
                 textAnchor="middle", fontName="Helvetica-Oblique", fontSize=7, fillColor=TEXT_MUTED))
    return d


def draw_workflow_diagram() -> Drawing:
    d = Drawing(510, 140)
    d.add(Rect(0, 0, 510, 140, fillColor=SAND, strokeColor=BORDER, strokeWidth=1, rx=8, ry=8))

    steps = [
        ("1. Search", "Dates & Guests", OBSIDIAN),
        ("2. Quote", "Decimal Pricing", UMBER),
        ("3. Hold", "15-min TTL Lock", OLIVE),
        ("4. Checkout", "PENDING_PAYMENT", ESPRESSO),
        ("5. Webhook", "HMAC-SHA256", OLIVE_DEEP),
        ("6. Confirmed", "Or Released", OBSIDIAN),
    ]
    w, h, gap, x0, y0 = 70, 48, 12, 15, 62
    for i, (t, s, c) in enumerate(steps):
        x = x0 + i * (w + gap)
        d.add(Rect(x, y0, w, h, fillColor=c, strokeColor=OBSIDIAN, strokeWidth=0.5, rx=5, ry=5))
        d.add(String(x + w / 2, y0 + 28, t, textAnchor="middle", fontName="Helvetica-Bold", fontSize=7.6, fillColor=SAND))
        d.add(String(x + w / 2, y0 + 15, s, textAnchor="middle", fontName="Helvetica", fontSize=6.3, fillColor=OLIVE_TINT))
        if i < len(steps) - 1:
            ax1 = x + w
            ax2 = x + w + gap
            d.add(Line(ax1, y0 + h / 2, ax2, y0 + h / 2, strokeColor=UMBER, strokeWidth=1.1))
            d.add(Polygon([ax2, y0 + h / 2, ax2 - 4, y0 + h / 2 + 2.5, ax2 - 4, y0 + h / 2 - 2.5], fillColor=UMBER, strokeColor=UMBER))

    # Failure / Cancel return paths
    d.add(Rect(130, 18, 250, 24, fillColor=OLIVE_TINT, strokeColor=OLIVE, strokeWidth=0.6, rx=4, ry=4))
    d.add(String(255, 27, "Hold Expired  |  Payment Failed  |  Policy Cancel  ->  Restore available_units",
                 textAnchor="middle", fontName="Helvetica-Bold", fontSize=6.8, fillColor=OLIVE_DEEP))
    d.add(Line(215, 62, 215, 42, strokeColor=OLIVE, strokeWidth=0.9))
    d.add(Line(455, 62, 340, 42, strokeColor=OLIVE, strokeWidth=0.9))

    d.add(String(255, 5, "Figure 1: Atomic Reservation State Machine & Inventory Release Guarantee",
                 textAnchor="middle", fontName="Helvetica-Oblique", fontSize=7, fillColor=TEXT_MUTED))
    return d


def header_footer(canvas, doc, doc_label: str):
    canvas.saveState()
    canvas.setStrokeColor(BORDER)
    canvas.setLineWidth(0.5)
    canvas.line(0.65 * inch, 0.55 * inch, letter[0] - 0.65 * inch, 0.55 * inch)
    canvas.setFont("Helvetica", 7.5)
    canvas.setFillColor(TEXT_MUTED)
    canvas.drawString(0.65 * inch, 0.38 * inch, f"TripSphere • {doc_label}")
    canvas.drawRightString(letter[0] - 0.65 * inch, 0.38 * inch, f"Page {doc.page}")
    canvas.restoreState()


def generate_architecture_pdf():
    st = build_styles()
    path = OUT_DIR / "TripSphere_Architecture_Design.pdf"
    doc = SimpleDocTemplate(
        str(path), pagesize=letter,
        leftMargin=0.65 * inch, rightMargin=0.65 * inch,
        topMargin=0.55 * inch, bottomMargin=0.72 * inch,
    )
    story = [
        make_banner(
            st,
            "Project 11 • Technical Architecture Specification • v1.0",
            "TripSphere Architecture Design",
            "Multi-service Travel Search, Hotel Inventory & Reservation Platform engineered for strict concurrency safety, Decimal pricing precision, and editorial UX.",
        ),
        Spacer(1, 14),
        Paragraph("1. Executive System Architecture", st["h2"]),
        Paragraph(
            "TripSphere separates user presentation, authoritative transactional booking workflows, and stateless pricing/ranking computation into three independently deployable services backed by PostgreSQL 16 and Redis 7. Zero authoritative business state is duplicated across services.",
            st["body"],
        ),
        Spacer(1, 6),
        draw_architecture_diagram(),
        Spacer(1, 12),
        Paragraph("2. Service Ownership & Technology Matrix", st["h2"]),
        make_table(
            st,
            ["Component", "Technology Stack", "Authoritative Responsibility", "Port / Exposure"],
            [
                ["Web Frontend\n(apps/web)", "Next.js 15 App Router, React 19, TypeScript, Tailwind CSS, TanStack Query, Zod", "Traveler search UI, room comparison, checkout countdown, itineraries, manager portal. Zero trusted business logic.", "3000 (Public)"],
                ["Core Booking API\n(services/api)", "Node.js 22, Express, TypeScript, JWT/scrypt, Zod, Vitest, Supertest", "Auth & RBAC, property CRUD, atomic holds, reservations, payments, webhooks, refunds, audit logs, metrics.", "4000 (API Gateway)"],
                ["Pricing & Search\n(services/python-engine)", "Python 3.13, FastAPI, Pydantic v2, Decimal, pytest", "Seasonal multipliers, occupancy fees, promo/LOS discounts, tax rates, cancellation fee math, weighted ranking.", "8000 (Internal)"],
                ["Primary Database\n(database/)", "PostgreSQL 16 (migrations + constraints + indexes)", "Users, properties, room types, rate plans, room_inventory ledger, holds, reservations, payments, webhook_events.", "5432 (Private)"],
                ["Cache & Jobs", "Redis 7 (AOF enabled) + Background Expiry Worker", "Hold expiry sweep every 30s, response caching, rate-limit backing store, retry-safe notification queue.", "6379 (Private)"],
            ],
            [1.45 * inch, 1.9 * inch, 2.75 * inch, 1.0 * inch],
        ),
        PageBreak(),
        Paragraph("3. Data Model & Concurrency Safety (Capstone Challenge)", st["h2"]),
        Paragraph(
            "To guarantee that two travelers can never reserve the same room for overlapping dates, TripSphere models inventory as a date-based ledger (room_inventory) with half-open calendar-date intervals [check_in, check_out). Every state transition preserves the strict conservation invariant: available_units + held_units + reserved_units = total_units.",
            st["body"],
        ),
        make_table(
            st,
            ["Concurrency Mechanism", "Where Enforced", "Failure Prevented"],
            [
                ["Deterministic Lock Ordering", "SELECT ... FOR UPDATE ordered by (room_type_id, inventory_date) / AsyncMutex in memory mode", "Deadlocks & lost-update double bookings under parallel checkout traffic."],
                ["Conservation CHECK Constraint", "database/migrations/001_init_schema.sql", "Negative availability or drifted unit counts across holds/bookings."],
                ["TTL Hold Expiry Sweeper", "Background interval (30s) + pre-hold sweep + /holds/sweep-expired", "Stale holds permanently locking rooms after abandoned checkouts."],
                ["Idempotency Keys", "holds, reservations, payments, webhook_events (UNIQUE provider_event_id)", "Duplicate charges or double transitions on network retries/callbacks."],
                ["HMAC-SHA256 Webhooks", "crypto.timingSafeEqual on raw JSON payload body", "Forged callbacks or premature confirmation before payment succeeds."],
            ],
            [1.8 * inch, 2.55 * inch, 2.75 * inch],
        ),
        Spacer(1, 10),
        Paragraph("4. Security, Observability & DevOps Architecture", st["h2"]),
        make_table(
            st,
            ["Concern", "Implementation Detail"],
            [
                ["Authentication & Tokens", "scrypt password hashing with 16-byte random salt + timing-safe comparison. Short-lived JWT access tokens (15m) paired with rotating, revocable refresh tokens (7d JTI ledger)."],
                ["RBAC & Ownership", "Four roles: traveler, property_manager, support_agent, admin. Resource-level ownership checks block cross-traveler booking reads and cross-property inventory edits."],
                ["Input & Error Hygiene", "All untrusted payloads validated server-side via Zod (Node) and Pydantic v2 (Python). Centralized error handler strips stack traces and returns structured { error: { code, message, requestId } }."],
                ["Observability", "Correlation IDs (x-request-id) across all responses, structured JSON logs, /health and /ready probes, and Prometheus-compatible /metrics endpoint."],
                ["Containers & CI/CD", "Multi-stage Dockerfiles for all 3 services, docker-compose.yml with healthchecks and named volumes, plus GitHub Actions pipeline (.github/workflows/ci.yml)."],
            ],
            [1.85 * inch, 5.25 * inch],
        ),
        Spacer(1, 10),
        Paragraph("5. Key Architectural Trade-Offs & Honest Disclosure", st["h2"]),
        Paragraph(
            "1. Local Memory Adapter vs. PostgreSQL: Because Docker/PostgreSQL may not be installed in every evaluation laptop, services/api supports DATA_STORE_MODE=memory using an AsyncMutex-serialized store implementing the exact same invariants alongside full PostgreSQL 16 DDL migrations in database/migrations/.",
            st["body"],
        ),
        Paragraph(
            "2. Pricing Engine Graceful Degradation: The Express API calls the FastAPI engine with a strict 3000ms AbortController timeout. If the Python service is temporarily unavailable, a deterministic local fallback prevents checkout outages.",
            st["body"],
        ),
        Paragraph(
            "3. Sandbox Integrations: Payments, email outbox delivery, and geocoding run in safe sandbox/mock modes using synthetic data only.",
            st["body"],
        ),
    ]
    doc.build(
        story,
        onFirstPage=lambda c, d: header_footer(c, d, "Architecture Design Specification"),
        onLaterPages=lambda c, d: header_footer(c, d, "Architecture Design Specification"),
    )
    print(f"Generated {path}")


def generate_workflow_pdf():
    st = build_styles()
    path = OUT_DIR / "TripSphere_Functionalities_and_Workflow.pdf"
    doc = SimpleDocTemplate(
        str(path), pagesize=letter,
        leftMargin=0.65 * inch, rightMargin=0.65 * inch,
        topMargin=0.55 * inch, bottomMargin=0.72 * inch,
    )
    story = [
        make_banner(
            st,
            "Project 11 • Functional & Operational Handbook • v1.0",
            "TripSphere Functionalities & Workflow",
            "Complete business workflows, user role journeys, pricing & cancellation rules, UI sitemap, incident recovery procedures, and 15-assessment traceability.",
        ),
        Spacer(1, 14),
        Paragraph("1. End-to-End Reservation & Payment Workflow", st["h2"]),
        Paragraph(
            "Every TripSphere booking follows a strict, auditable state machine from discovery through settlement and optional policy-compliant cancellation. No booking can ever reach CONFIRMED without a verified payment webhook callback.",
            st["body"],
        ),
        Spacer(1, 6),
        draw_workflow_diagram(),
        Spacer(1, 12),
        Paragraph("2. User Roles & Permission Matrix (RBAC)", st["h2"]),
        make_table(
            st,
            ["Role", "Demo Account", "Permitted Capabilities"],
            [
                ["Traveler", "traveler@tripsphere.demo\n(Traveler123!)", "Search properties, compare rooms/rate plans, request quotes, hold rooms, pay in sandbox, view own itineraries, cancel own bookings."],
                ["Property Manager", "manager@tripsphere.demo\n(Manager123!)", "All traveler reads + access Manager Portal, view bookings & revenue for own properties, adjust date-based room inventory & stop-sell flags."],
                ["Support Agent", "support@tripsphere.demo\n(Support123!)", "Inspect reservations across properties, review audit logs and notifications, assist with cancellations and dispute verification."],
                ["Platform Admin", "admin@tripsphere.demo\n(Admin123!)", "Full visibility across all properties, inventory ledgers, reservations, holds, audit events, and operational recovery actions."],
            ],
            [1.35 * inch, 1.95 * inch, 3.8 * inch],
        ),
        Spacer(1, 10),
        Paragraph("3. Core Functional Modules & Visual Theme", st["h2"]),
        Paragraph(
            "The web UI implements a warm luxury hospitality aesthetic built from Obsidian Black (#161412), Espresso Brown (#2E1F18), Walnut Umber (#6B4A35), Olive Green (#4F5D3A), and Warm Sand Cream (#F7F4EE).",
            st["body"],
        ),
        make_table(
            st,
            ["Module / Route", "Core Capabilities"],
            [
                ["Explore & Search\n(/)", "Destination search, date pickers, guest selector, stay-type chips (Villa, Boutique, Hotel, Lodge), sorting, availability indicators, trust strip."],
                ["Property Detail\n(/properties/[id])", "Gallery, amenities, cancellation policy, room & rate-plan comparison (FLEX, BNB, NONREF), live Decimal quote breakdown, promo codes (OLIVE10, TRIPSAVE15, EARLYBIRD5), atomic Hold CTA."],
                ["Checkout & Sandbox\n(/checkout)", "Live 15-minute hold countdown timer, Zod-validated guest form, PENDING_PAYMENT creation, and interactive Approve / Simulate Card Decline buttons."],
                ["Itineraries\n(/itineraries)", "Traveler booking history, status pills, receipt totals, policy-aware Cancel & Refund button, and delivered notification inbox."],
                ["Manager Portal\n(/manager)", "KPI dashboard (properties, confirmed bookings, active holds, revenue), date-level inventory editor, reservations table, and immutable audit log."],
                ["Auth & Demo Roles\n(/login)", "Registration & login backed by scrypt + JWT refresh rotation, with quick-fill buttons for all 4 synthetic demo roles."],
            ],
            [1.75 * inch, 5.35 * inch],
        ),
        PageBreak(),
        Paragraph("4. Dynamic Pricing & Cancellation Policy Rules", st["h2"]),
        make_table(
            st,
            ["Rule Category", "Specification"],
            [
                ["Seasonal Multipliers", "Peak (Jun-Aug: 1.22x-1.28x, Dec: 1.30x) • Shoulder (Mar-May, Sep-Oct: 1.00x-1.10x) • Low (Jan-Feb, Nov: 0.92x-0.96x)."],
                ["Occupancy Surcharge", "First 2 guests per room included in base rate. Extra adults incur $35.00 per guest per night."],
                ["Length-of-Stay & Promo", "5+ nights: 8% discount • 7+ nights: 12% discount. Promo codes: OLIVE10 (10%), TRIPSAVE15 (15%), EARLYBIRD5 (5%)."],
                ["Regional Taxes", "US 12% • GB 20% • IN 18% • FR/IT/JP/ES/MA 10%. Strict ROUND_HALF_UP to 2 decimal places."],
                ["Cancellation Policies", "FLEX_48 (free >= 48h, 25% late fee) • MOD_72 (free >= 72h, 50% late fee) • STRICT_NONREF (100% fee always)."],
            ],
            [1.85 * inch, 5.25 * inch],
        ),
        Spacer(1, 10),
        Paragraph("5. Assessment Coverage Matrix (15 Mandatory Assessments)", st["h2"]),
        make_table(
            st,
            ["Assessment", "Primary Deliverable", "Verification Evidence"],
            [
                ["01 Travel Frontend", "apps/web (Next.js 15, Tailwind, TanStack Query)", "Production build passes; 6 functional routes."],
                ["02 Booking Backend APIs", "services/api (/api/v1 REST endpoints)", "Vitest + Supertest suite passes."],
                ["03 Reservation Database", "database/migrations/001 & 002 + seeds", "CHECK/UNIQUE/FK constraints + triggers."],
                ["04 Booking Security", "scrypt, JWT rotation, RBAC, HMAC webhooks", "Revocation, 403 ownership & bad-sig tests."],
                ["05 Python Pricing Engine", "services/python-engine/app/pricing.py", "pytest Decimal precision & policy tests."],
                ["06 FastAPI Search/Analytics", "services/python-engine/app/search_analytics.py", "Weighted rank & destination metrics tests."],
                ["07 Consistency Engine", "reservationEngine.ts (mutex + TTL sweeper)", "5-way concurrent last-room test (1x201, 4x409)."],
                ["08 Travel Integrations", "Payment sandbox, webhook HMAC, email outbox", "Duplicate webhook idempotency tests."],
                ["09 Docker Travel Stack", "3 Dockerfiles + docker-compose.yml", "Healthchecks, internal net, named volumes."],
                ["10 Git Collaboration", "Semantic commits, .gitignore, v1.0.0 tag", "Clean Git history, zero committed secrets."],
                ["11 Travel CI/CD", ".github/workflows/ci.yml", "Automated tests, web build, Docker checks."],
                ["12 Reservation Testing", "pytest + Vitest + Supertest suites", "Dates, expiry, failure, race, refund tests."],
                ["13 API Documentation", "docs/openapi.yaml + Postman collection", "Full OpenAPI 3.1 contract + importable JSON."],
                ["14 Production Deployment", "Compose + env template + docs", "HTTPS/private-DB deployment checklist."],
                ["15 Incident Simulation", "docs/INCIDENT_PLAYBOOK_AND_RCA.md", "6 RCAs mapped to automated regression tests."],
            ],
            [1.85 * inch, 2.85 * inch, 2.4 * inch],
        ),
    ]
    doc.build(
        story,
        onFirstPage=lambda c, d: header_footer(c, d, "Functionalities & Workflow Handbook"),
        onLaterPages=lambda c, d: header_footer(c, d, "Functionalities & Workflow Handbook"),
    )
    print(f"Generated {path}")


if __name__ == "__main__":
    generate_architecture_pdf()
    generate_workflow_pdf()
