import crypto from 'node:crypto';
import cors from 'cors';
import express, { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { z } from 'zod';
import { config } from './config';
import { AuthenticatedRequest, requireAuth, requireRoles } from './middleware/auth';
import {
  computeWebhookSignature,
  hashPassword,
  signAccessToken,
  signRefreshToken,
  toSafeUser,
  verifyPassword,
  verifyRefreshToken,
} from './security';
import { getPricingQuote } from './services/pricingClient';
import {
  cancelReservation,
  createInventoryHold,
  createReservationFromHold,
  processPaymentOutcome,
  sweepExpiredHolds,
} from './services/reservationEngine';
import { store } from './store';
import { AppError, logJson, metrics } from './utils/core';
import { addDays, enumerateStayDates, todayIsoDate } from './utils/dates';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: config.corsOrigins.includes('*') ? true : config.corsOrigins,
      credentials: true,
    })
  );

  // Capture raw body for webhook HMAC verification
  app.use(
    express.json({
      limit: '1mb',
      verify: (req: Request & { rawBody?: string }, _res, buf) => {
        req.rawBody = buf.toString('utf8');
      },
    })
  );

  // Request ID & structured request logging
  app.use((req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const requestId = (req.headers['x-request-id'] as string) || crypto.randomUUID();
    req.requestId = requestId;
    res.setHeader('x-request-id', requestId);
    metrics.httpRequestsTotal++;
    const start = Date.now();
    res.on('finish', () => {
      if (config.env !== 'test') {
        logJson('info', 'http.request', {
          requestId,
          method: req.method,
          path: req.path,
          statusCode: res.statusCode,
          durationMs: Date.now() - start,
        });
      }
    });
    next();
  });

  // Gentle rate limiting on auth endpoints
  const authLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: config.env === 'test' ? 500 : 40,
    standardHeaders: true,
    legacyHeaders: false,
  });

  // ------------------------------------------------------------------
  // Health, Readiness & Metrics
  // ------------------------------------------------------------------
  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'tripsphere-api',
      version: '1.0.0',
      dataStoreMode: config.dataStoreMode,
    });
  });

  app.get('/ready', (_req, res) => {
    res.json({
      status: 'ready',
      propertiesCount: store.properties.size,
      roomTypesCount: store.roomTypes.size,
      inventoryDaysCount: store.inventory.size,
    });
  });

  app.get('/metrics', (_req, res) => {
    const lines = [
      '# HELP tripsphere_http_requests_total Total HTTP requests handled',
      '# TYPE tripsphere_http_requests_total counter',
      `tripsphere_http_requests_total ${metrics.httpRequestsTotal}`,
      `tripsphere_holds_created_total ${metrics.holdsCreatedTotal}`,
      `tripsphere_holds_expired_total ${metrics.holdsExpiredTotal}`,
      `tripsphere_reservations_confirmed_total ${metrics.reservationsConfirmedTotal}`,
      `tripsphere_reservations_cancelled_total ${metrics.reservationsCancelledTotal}`,
      `tripsphere_payment_failures_total ${metrics.paymentFailuresTotal}`,
      `tripsphere_duplicate_webhooks_ignored_total ${metrics.duplicateWebhooksIgnoredTotal}`,
      `tripsphere_inventory_conflicts_total ${metrics.inventoryConflictsTotal}`,
    ];
    res.setHeader('content-type', 'text/plain; charset=utf-8');
    res.send(lines.join('\n') + '\n');
  });

  // ------------------------------------------------------------------
  // Auth Endpoints (/api/v1/auth)
  // ------------------------------------------------------------------
  const registerSchema = z.object({
    email: z.string().email(),
    password: z.string().min(8).max(100),
    fullName: z.string().min(2).max(100),
    phone: z.string().max(30).optional(),
  });

  app.post('/api/v1/auth/register', authLimiter, (req, res, next) => {
    try {
      const data = registerSchema.parse(req.body);
      const exists = [...store.users.values()].some((u) => u.email.toLowerCase() === data.email.toLowerCase());
      if (exists) throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists');

      const user = {
        id: crypto.randomUUID(),
        email: data.email.toLowerCase(),
        fullName: data.fullName,
        phone: data.phone,
        passwordHash: hashPassword(data.password),
        role: 'traveler' as const,
        isActive: true,
        createdAt: new Date().toISOString(),
      };
      store.users.set(user.id, user);

      const accessToken = signAccessToken(user);
      const refresh = signRefreshToken(user.id);
      store.refreshTokens.set(refresh.jti, {
        jti: refresh.jti,
        userId: user.id,
        expiresAt: refresh.expiresAt,
      });

      res.status(201).json({
        user: toSafeUser(user),
        accessToken,
        refreshToken: refresh.token,
        expiresIn: config.jwtAccessTtlSeconds,
      });
    } catch (err) {
      next(err);
    }
  });

  const loginSchema = z.object({
    email: z.string().email(),
    password: z.string().min(1),
  });

  app.post('/api/v1/auth/login', authLimiter, (req, res, next) => {
    try {
      const data = loginSchema.parse(req.body);
      const user = [...store.users.values()].find((u) => u.email.toLowerCase() === data.email.toLowerCase());
      if (!user || !verifyPassword(data.password, user.passwordHash)) {
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
      }
      const accessToken = signAccessToken(user);
      const refresh = signRefreshToken(user.id);
      store.refreshTokens.set(refresh.jti, {
        jti: refresh.jti,
        userId: user.id,
        expiresAt: refresh.expiresAt,
      });

      res.json({
        user: toSafeUser(user),
        accessToken,
        refreshToken: refresh.token,
        expiresIn: config.jwtAccessTtlSeconds,
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/v1/auth/refresh', (req, res, next) => {
    try {
      const { refreshToken } = z.object({ refreshToken: z.string().min(1) }).parse(req.body);
      const payload = verifyRefreshToken(refreshToken);
      const record = store.refreshTokens.get(payload.jti);
      if (!record || record.revokedAt) {
        throw new AppError(401, 'REFRESH_TOKEN_REVOKED', 'Refresh token has been revoked or rotated');
      }
      const user = store.users.get(payload.sub);
      if (!user) throw new AppError(401, 'USER_NOT_FOUND', 'Account no longer exists');

      const nextRefresh = signRefreshToken(user.id);
      record.revokedAt = new Date().toISOString();
      record.replacedByJti = nextRefresh.jti;
      store.refreshTokens.set(nextRefresh.jti, {
        jti: nextRefresh.jti,
        userId: user.id,
        expiresAt: nextRefresh.expiresAt,
      });

      res.json({
        accessToken: signAccessToken(user),
        refreshToken: nextRefresh.token,
        expiresIn: config.jwtAccessTtlSeconds,
      });
    } catch (err) {
      if (err instanceof AppError) return next(err);
      next(new AppError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid or expired'));
    }
  });

  app.post('/api/v1/auth/logout', (req, res) => {
    const refreshToken = typeof req.body?.refreshToken === 'string' ? req.body.refreshToken : undefined;
    if (refreshToken) {
      try {
        const payload = verifyRefreshToken(refreshToken);
        const rec = store.refreshTokens.get(payload.jti);
        if (rec) rec.revokedAt = new Date().toISOString();
      } catch {
        // Silent idempotent logout
      }
    }
    res.json({ message: 'Logged out successfully' });
  });

  app.get('/api/v1/auth/me', requireAuth, (req: AuthenticatedRequest, res, next) => {
    const user = store.users.get(req.user!.id);
    if (!user) return next(new AppError(404, 'USER_NOT_FOUND', 'User not found'));
    res.json({ user: toSafeUser(user) });
  });

  // ------------------------------------------------------------------
  // Property Search, Details & Availability (/api/v1/properties)
  // ------------------------------------------------------------------
  app.get('/api/v1/properties', async (req, res, next) => {
    try {
      await sweepExpiredHolds();
      const q = String(req.query.q ?? '').trim().toLowerCase();
      const checkIn = typeof req.query.checkIn === 'string' ? req.query.checkIn : addDays(todayIsoDate(), 7);
      const checkOut = typeof req.query.checkOut === 'string' ? req.query.checkOut : addDays(todayIsoDate(), 10);
      const guests = Math.max(1, Number(req.query.guests ?? 2));
      const minStars = Number(req.query.minStars ?? 0);
      const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : undefined;
      const propertyType = typeof req.query.propertyType === 'string' ? req.query.propertyType : undefined;
      const sortBy = String(req.query.sortBy ?? 'recommended');

      const dates = enumerateStayDates(checkIn, checkOut);

      const items = [...store.properties.values()]
        .filter((p) => p.isPublished)
        .filter((p) => {
          if (q && !(
            p.name.toLowerCase().includes(q) ||
            p.destination.toLowerCase().includes(q) ||
            p.city.toLowerCase().includes(q) ||
            p.country.toLowerCase().includes(q)
          )) return false;
          if (minStars && p.starRating < minStars) return false;
          if (propertyType && propertyType !== 'all' && p.propertyType !== propertyType) return false;
          return true;
        })
        .map((p) => {
          const rooms = [...store.roomTypes.values()].filter((r) => r.propertyId === p.id);
          const roomAvail = rooms.map((r) => {
            const minAvail = dates.reduce((acc, d) => {
              const row = store.inventory.get(store.invKey(r.id, d));
              return Math.min(acc, row && !row.isClosed ? row.availableUnits : 0);
            }, Infinity);
            return { room: r, minAvail: minAvail === Infinity ? 0 : minAvail };
          });
          const eligibleRooms = roomAvail.filter((ra) => ra.room.maxOccupancy >= guests && ra.minAvail > 0);
          const minPrice = rooms.length ? Math.min(...rooms.map((r) => r.basePrice)) : 0;
          const totalAvail = roomAvail.reduce((s, ra) => s + ra.minAvail, 0);
          const totalUnits = rooms.reduce((s, r) => s + r.totalUnits, 0);
          const availRatio = totalUnits > 0 ? totalAvail / totalUnits : 0;
          const rankScore = Number((0.35 * availRatio + 0.35 * (p.reviewScore / 5) + 0.30 * (p.starRating / 5)).toFixed(3));
          return {
            ...p,
            minNightlyPrice: minPrice,
            availableUnitsForDates: totalAvail,
            hasEligibleRoom: eligibleRooms.length > 0,
            roomsCount: rooms.length,
            rankingScore: rankScore,
            policy: store.policies.get(p.cancellationPolicyCode),
          };
        })
        .filter((item) => (maxPrice ? item.minNightlyPrice <= maxPrice : true));

      if (sortBy === 'price_asc') items.sort((a, b) => a.minNightlyPrice - b.minNightlyPrice);
      else if (sortBy === 'price_desc') items.sort((a, b) => b.minNightlyPrice - a.minNightlyPrice);
      else if (sortBy === 'rating_desc') items.sort((a, b) => b.reviewScore - a.reviewScore);
      else items.sort((a, b) => b.rankingScore - a.rankingScore);

      res.json({
        checkIn,
        checkOut,
        nights: dates.length,
        guests,
        total: items.length,
        properties: items,
      });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/v1/properties/:id', async (req, res, next) => {
    try {
      await sweepExpiredHolds();
      const property = store.properties.get(req.params.id);
      if (!property) throw new AppError(404, 'PROPERTY_NOT_FOUND', 'Property not found');
      const checkIn = typeof req.query.checkIn === 'string' ? req.query.checkIn : addDays(todayIsoDate(), 7);
      const checkOut = typeof req.query.checkOut === 'string' ? req.query.checkOut : addDays(todayIsoDate(), 10);
      const guests = Math.max(1, Number(req.query.guests ?? 2));
      const dates = enumerateStayDates(checkIn, checkOut);

      const rooms = [...store.roomTypes.values()]
        .filter((r) => r.propertyId === property.id)
        .map((r) => {
          const minAvail = dates.reduce((acc, d) => {
            const row = store.inventory.get(store.invKey(r.id, d));
            return Math.min(acc, row && !row.isClosed ? row.availableUnits : 0);
          }, Infinity);
          const ratePlans = [...store.ratePlans.values()].filter((rp) => rp.roomTypeId === r.id);
          return {
            ...r,
            availableUnitsForDates: minAvail === Infinity ? 0 : minAvail,
            meetsCapacity: r.maxOccupancy >= guests,
            ratePlans,
          };
        });

      res.json({
        property,
        policy: store.policies.get(property.cancellationPolicyCode),
        checkIn,
        checkOut,
        nights: dates.length,
        rooms,
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/v1/pricing/quote', async (req, res, next) => {
    try {
      const schema = z.object({
        roomTypeId: z.string(),
        ratePlanId: z.string(),
        checkIn: z.string(),
        checkOut: z.string(),
        roomsCount: z.number().int().min(1).max(10).default(1),
        guestsCount: z.number().int().min(1).max(30).default(2),
        promoCode: z.string().optional(),
      });
      const body = schema.parse(req.body);
      const room = store.roomTypes.get(body.roomTypeId);
      if (!room) throw new AppError(404, 'ROOM_TYPE_NOT_FOUND', 'Room type not found');
      const prop = store.properties.get(room.propertyId)!;
      const rp = store.ratePlans.get(body.ratePlanId);
      if (!rp || rp.roomTypeId !== room.id) throw new AppError(400, 'INVALID_RATE_PLAN', 'Invalid rate plan');

      const quote = await getPricingQuote({
        baseNightlyRate: room.basePrice,
        currency: room.currency,
        checkIn: body.checkIn,
        checkOut: body.checkOut,
        roomsCount: body.roomsCount,
        guestsCount: body.guestsCount,
        maxOccupancyPerRoom: room.maxOccupancy,
        ratePlanMultiplier: rp.multiplier,
        ratePlanDiscountPercent: rp.discountPercent,
        countryCode: prop.countryCode,
        promoCode: body.promoCode,
      });
      res.json({ quote });
    } catch (err) {
      next(err);
    }
  });

  // ------------------------------------------------------------------
  // Inventory Holds (/api/v1/holds)
  // ------------------------------------------------------------------
  app.post('/api/v1/holds', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const schema = z.object({
        roomTypeId: z.string(),
        ratePlanId: z.string(),
        checkIn: z.string(),
        checkOut: z.string(),
        roomsCount: z.number().int().min(1).max(5).default(1),
        guestsCount: z.number().int().min(1).max(20).default(2),
        ttlMinutes: z.number().min(0.01).max(60).optional(),
      });
      const body = schema.parse(req.body);
      const idempotencyKey = (req.headers['idempotency-key'] as string) || undefined;
      const result = await createInventoryHold({
        userId: req.user!.id,
        ...body,
        idempotencyKey,
        requestId: req.requestId,
      });
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/v1/holds/sweep-expired', async (_req, res, next) => {
    try {
      const expiredCount = await sweepExpiredHolds();
      res.json({ expiredCount });
    } catch (err) {
      next(err);
    }
  });

  // ------------------------------------------------------------------
  // Reservations & Itineraries (/api/v1/reservations)
  // ------------------------------------------------------------------
  app.post('/api/v1/reservations', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const schema = z.object({
        holdId: z.string(),
        promoCode: z.string().optional(),
        specialRequests: z.string().max(500).optional(),
        guests: z
          .array(
            z.object({
              fullName: z.string().min(2).max(100),
              email: z.string().email().optional(),
              isPrimary: z.boolean().default(false),
              ageCategory: z.enum(['adult', 'child']).default('adult'),
            })
          )
          .min(1),
      });
      const body = schema.parse(req.body);
      const idempotencyKey = (req.headers['idempotency-key'] as string) || undefined;
      const result = await createReservationFromHold({
        userId: req.user!.id,
        holdId: body.holdId,
        guests: body.guests,
        promoCode: body.promoCode,
        specialRequests: body.specialRequests,
        idempotencyKey,
        requestId: req.requestId,
      });
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/v1/reservations/mine', requireAuth, (req: AuthenticatedRequest, res) => {
    const items = [...store.reservations.values()]
      .filter((r) => r.userId === req.user!.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((r) => ({
        ...r,
        property: store.properties.get(r.propertyId),
        roomType: store.roomTypes.get(r.roomTypeId),
        payment: [...store.payments.values()].find((p) => p.reservationId === r.id),
        refund: [...store.refunds.values()].find((rf) => rf.reservationId === r.id),
      }));
    res.json({ reservations: items });
  });

  app.get('/api/v1/reservations/:id', requireAuth, (req: AuthenticatedRequest, res, next) => {
    const reservation = store.reservations.get(String(req.params.id));
    if (!reservation) return next(new AppError(404, 'RESERVATION_NOT_FOUND', 'Reservation not found'));
    const prop = store.properties.get(reservation.propertyId)!;
    const isOwner = reservation.userId === req.user!.id;
    const isStaff =
      req.user!.role === 'admin' ||
      req.user!.role === 'support_agent' ||
      (req.user!.role === 'property_manager' && prop.managerId === req.user!.id);
    if (!isOwner && !isStaff) {
      return next(new AppError(403, 'FORBIDDEN', 'You do not have access to this reservation'));
    }
    res.json({
      reservation,
      property: prop,
      roomType: store.roomTypes.get(reservation.roomTypeId),
      payment: [...store.payments.values()].find((p) => p.reservationId === reservation.id),
      refund: [...store.refunds.values()].find((rf) => rf.reservationId === reservation.id),
    });
  });

  app.post('/api/v1/reservations/:id/cancel', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const schema = z.object({ reason: z.string().min(3).max(300).default('Traveler requested cancellation') });
      const { reason } = schema.parse(req.body ?? {});
      const result = await cancelReservation({
        reservationId: String(req.params.id),
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        reason,
        requestId: req.requestId,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // ------------------------------------------------------------------
  // Payments Sandbox & HMAC Webhooks (/api/v1/payments)
  // ------------------------------------------------------------------
  app.post('/api/v1/payments/sandbox/complete', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const schema = z.object({
        providerIntentId: z.string(),
        outcome: z.enum(['succeeded', 'failed']),
        failureReason: z.string().optional(),
      });
      const body = schema.parse(req.body);
      const payment = [...store.payments.values()].find((p) => p.providerIntentId === body.providerIntentId);
      if (!payment) throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment intent not found');
      const reservation = store.reservations.get(payment.reservationId)!;
      if (reservation.userId !== req.user!.id && req.user!.role !== 'admin') {
        throw new AppError(403, 'FORBIDDEN', 'You do not own this payment');
      }

      const eventPayload = JSON.stringify({
        eventId: `evt_sbx_${payment.providerIntentId}_${body.outcome}`,
        providerIntentId: body.providerIntentId,
        outcome: body.outcome,
        failureReason: body.failureReason,
      });
      const sig = computeWebhookSignature(eventPayload);
      const result = await processPaymentOutcome({
        providerIntentId: body.providerIntentId,
        outcome: body.outcome,
        failureReason: body.failureReason,
        providerEventId: `evt_sbx_${payment.providerIntentId}_${body.outcome}`,
        signature: sig,
        rawPayload: eventPayload,
        requestId: req.requestId,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/v1/payments/webhook', async (req: Request & { rawBody?: string }, res, next) => {
    try {
      const schema = z.object({
        eventId: z.string().min(1),
        providerIntentId: z.string().min(1),
        outcome: z.enum(['succeeded', 'failed']),
        failureReason: z.string().optional(),
      });
      const body = schema.parse(req.body);
      const signature = req.headers['x-tripsphere-signature'] as string | undefined;
      const raw = req.rawBody ?? JSON.stringify(req.body);
      const result = await processPaymentOutcome({
        providerIntentId: body.providerIntentId,
        outcome: body.outcome,
        failureReason: body.failureReason,
        providerEventId: body.eventId,
        signature,
        rawPayload: raw,
        requestId: (req as AuthenticatedRequest).requestId,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // ------------------------------------------------------------------
  // Property Manager / Staff / Admin Portal (/api/v1/manager)
  // ------------------------------------------------------------------
  app.get(
    '/api/v1/manager/overview',
    requireAuth,
    requireRoles('property_manager', 'support_agent', 'admin'),
    (req: AuthenticatedRequest, res) => {
      const allProps = [...store.properties.values()].filter((p) =>
        req.user!.role === 'property_manager' ? p.managerId === req.user!.id : true
      );
      const propIds = new Set(allProps.map((p) => p.id));
      const allReservations = [...store.reservations.values()]
        .filter((r) => propIds.has(r.propertyId))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((r) => ({
          ...r,
          propertyName: store.properties.get(r.propertyId)?.name,
          roomName: store.roomTypes.get(r.roomTypeId)?.name,
        }));
      const confirmedRevenue = allReservations
        .filter((r) => r.status === 'CONFIRMED')
        .reduce((s, r) => s + r.totalAmount, 0);

      const activeHolds = [...store.holds.values()].filter(
        (h) => h.status === 'ACTIVE' && propIds.has(h.propertyId)
      ).length;

      res.json({
        stats: {
          managedProperties: allProps.length,
          totalReservations: allReservations.length,
          confirmedReservations: allReservations.filter((r) => r.status === 'CONFIRMED').length,
          activeHolds,
          confirmedRevenue: Number(confirmedRevenue.toFixed(2)),
        },
        properties: allProps.map((p) => {
          const rooms = [...store.roomTypes.values()].filter((r) => r.propertyId === p.id);
          return { ...p, rooms };
        }),
        reservations: allReservations.slice(0, 50),
        auditLogs: store.auditLogs.slice(-25).reverse(),
      });
    }
  );

  app.patch(
    '/api/v1/manager/inventory',
    requireAuth,
    requireRoles('property_manager', 'admin'),
    async (req: AuthenticatedRequest, res, next) => {
      try {
        const schema = z.object({
          roomTypeId: z.string(),
          date: z.string(),
          totalUnits: z.number().int().min(0).max(500).optional(),
          isClosed: z.boolean().optional(),
        });
        const body = schema.parse(req.body);
        const room = store.roomTypes.get(body.roomTypeId);
        if (!room) throw new AppError(404, 'ROOM_TYPE_NOT_FOUND', 'Room type not found');
        const prop = store.properties.get(room.propertyId)!;
        if (req.user!.role === 'property_manager' && prop.managerId !== req.user!.id) {
          throw new AppError(403, 'FORBIDDEN', 'You can only update inventory for your own properties');
        }

        const updated = await store.mutex.runExclusive(() => {
          const row = store.inventory.get(store.invKey(body.roomTypeId, body.date));
          if (!row) throw new AppError(404, 'INVENTORY_DATE_NOT_FOUND', 'Inventory date not found');
          if (body.totalUnits !== undefined) {
            const committed = row.heldUnits + row.reservedUnits;
            if (body.totalUnits < committed) {
              throw new AppError(
                409,
                'TOTAL_BELOW_COMMITTED',
                `Cannot set totalUnits below committed rooms (${committed}).`
              );
            }
            row.totalUnits = body.totalUnits;
            row.availableUnits = body.totalUnits - committed;
          }
          if (body.isClosed !== undefined) row.isClosed = body.isClosed;
          store.recordAudit({
            actorUserId: req.user!.id,
            entityType: 'room_inventory',
            entityId: body.roomTypeId,
            action: 'inventory.updated',
            requestId: req.requestId,
            metadata: body,
          });
          return row;
        });

        res.json({ inventory: updated });
      } catch (err) {
        next(err);
      }
    }
  );

  app.get('/api/v1/notifications/mine', requireAuth, (req: AuthenticatedRequest, res) => {
    const items = [...store.notifications.values()]
      .filter((n) => n.userId === req.user!.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ notifications: items });
  });

  // ------------------------------------------------------------------
  // 404 & Centralized Safe Error Handler
  // ------------------------------------------------------------------
  app.use((_req, res) => {
    res.status(404).json({
      error: { code: 'NOT_FOUND', message: 'API route not found' },
    });
  });

  app.use((err: unknown, req: AuthenticatedRequest, res: Response, _next: NextFunction) => {
    if (err instanceof AppError) {
      return res.status(err.statusCode).json({
        error: {
          code: err.code,
          message: err.message,
          requestId: req.requestId,
          ...(err.details ? { details: err.details } : {}),
        },
      });
    }
    if (err instanceof z.ZodError) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed',
          requestId: req.requestId,
          details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
        },
      });
    }
    logJson('error', 'unhandled_error', {
      requestId: req.requestId,
      error: err instanceof Error ? err.message : String(err),
    });
    return res.status(500).json({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred. Please try again later.',
        requestId: req.requestId,
      },
    });
  });

  return app;
}
