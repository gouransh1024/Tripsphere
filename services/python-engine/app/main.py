from __future__ import annotations

import time
import uuid
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .pricing import calculate_cancellation_fee, calculate_pricing_quote
from .schemas import (
    CancellationFeeRequest,
    CancellationFeeResponse,
    DestinationAnalyticsRequest,
    DestinationAnalyticsResponse,
    PricingQuoteRequest,
    PricingQuoteResponse,
    SearchRankRequest,
    SearchRankResponse,
)
from .search_analytics import aggregate_destination_analytics, rank_properties

app = FastAPI(
    title="TripSphere Pricing & Search Engine",
    version="1.0.0",
    description=(
        "Authoritative Python/FastAPI service for TripSphere dynamic pricing "
        "(Decimal currency precision), cancellation fee computation, search ranking, "
        "and destination analytics."
    ),
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


@app.middleware("http")
async def add_request_id_and_timing(request: Request, call_next):
    request_id = request.headers.get("x-request-id") or str(uuid.uuid4())
    start = time.perf_counter()
    response = await call_next(request)
    duration_ms = (time.perf_counter() - start) * 1000
    response.headers["x-request-id"] = request_id
    response.headers["x-response-time-ms"] = f"{duration_ms:.2f}"
    return response


@app.exception_handler(Exception)
async def safe_exception_handler(request: Request, exc: Exception):
    return JSONResponse(
        status_code=500,
        content={
            "error": {
                "code": "INTERNAL_ENGINE_ERROR",
                "message": "An unexpected pricing or analytics engine error occurred.",
                "requestId": request.headers.get("x-request-id"),
            }
        },
    )


@app.get("/health", tags=["Health"])
def health():
    return {"status": "ok", "service": "tripsphere-python-engine", "version": "1.0.0"}


@app.get("/ready", tags=["Health"])
def ready():
    return {"status": "ready", "checks": {"pricing_rules": "loaded", "ranking_model": "loaded"}}


@app.post("/api/v1/pricing/quote", response_model=PricingQuoteResponse, tags=["Pricing"])
def pricing_quote(payload: PricingQuoteRequest):
    return calculate_pricing_quote(payload)


@app.post("/api/v1/pricing/cancellation-fee", response_model=CancellationFeeResponse, tags=["Pricing"])
def cancellation_fee(payload: CancellationFeeRequest):
    return calculate_cancellation_fee(payload)


@app.post("/api/v1/search/properties", response_model=SearchRankResponse, tags=["Search"])
def search_properties(payload: SearchRankRequest):
    return rank_properties(payload)


@app.post(
    "/api/v1/analytics/destinations",
    response_model=DestinationAnalyticsResponse,
    tags=["Analytics"],
)
def destination_analytics(payload: DestinationAnalyticsRequest):
    return aggregate_destination_analytics(payload)
