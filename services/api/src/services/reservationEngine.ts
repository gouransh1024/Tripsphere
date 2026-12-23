import crypto from 'node:crypto';
import { config } from '../config';
import { generateBookingReference, sha256, verifyWebhookSignature } from '../security';
import { store } from '../store';
import {
  GuestInfo,
  InventoryDay,
  InventoryHold,
  NotificationRecord,
  PaymentRecord,
  RefundRecord,
  Reservation,
} from '../types';
import { AppError, logJson, metrics } from '../utils/core';
import { enumerateStayDates, hoursUntilCheckIn, roundMoney } from '../utils/dates';
import { getCancellationFee, getPricingQuote } from './pricingClient';

function enqueueNotification(
  userId: string,
  reservationId: string | undefined,
  template: string,
  subject: string,
  bodyPreview: string
): NotificationRecord {
  const notif: NotificationRecord = {
    id: crypto.randomUUID(),
    userId,
    reservationId,
    channel: 'email',
    template,
    subject,
    bodyPreview,
    status: 'SENT', // Console/sandbox adapter immediately delivers
    attempts: 1,
    createdAt: new Date().toISOString(),
    sentAt: new Date().toISOString(),
  };
  store.notifications.set(notif.id, notif);
  logJson('info', 'notification.dispatched', { notificationId: notif.id, template, userId, subject });
  return notif;
}

function getOrAssertInventoryRows(roomTypeId: string, dates: string[]): InventoryDay[] {
  const rows: InventoryDay[] = [];
  for (const d of dates) {
    const key = store.invKey(roomTypeId, d);
    const row = store.inventory.get(key);
    if (!row) {
      throw new AppError(400, 'DATE_OUT_OF_RANGE', `No inventory ledger configured for ${d}`);
    }
    rows.push(row);
  }
  return rows;
}

function releaseHoldUnitsLocked(hold: InventoryHold): void {
  const dates = enumerateStayDates(hold.checkIn, hold.checkOut);
  for (const d of dates) {
    const row = store.inventory.get(store.invKey(hold.roomTypeId, d));
    if (!row) continue;
    const toRelease = Math.min(row.heldUnits, hold.roomsCount);
    row.heldUnits -= toRelease;
    row.availableUnits += toRelease;
  }
}

export async function sweepExpiredHolds(now = new Date()): Promise<number> {
  return store.mutex.runExclusive(() => {
    let expiredCount = 0;
    for (const hold of store.holds.values()) {
      if (hold.status === 'ACTIVE' && new Date(hold.expiresAt).getTime() <= now.getTime()) {
        releaseHoldUnitsLocked(hold);
        hold.status = 'EXPIRED';
        hold.updatedAt = now.toISOString();
        expiredCount++;
        metrics.holdsExpiredTotal++;
        store.recordAudit({
          entityType: 'inventory_hold',
          entityId: hold.id,
          action: 'hold.expired',
          metadata: { roomTypeId: hold.roomTypeId, checkIn: hold.checkIn, checkOut: hold.checkOut },
        });
      }
    }
    return expiredCount;
  });
}

export async function createInventoryHold(params: {
  userId: string;
  roomTypeId: string;
  ratePlanId: string;
  checkIn: string;
  checkOut: string;
  roomsCount: number;
  guestsCount: number;
  idempotencyKey?: string;
  ttlMinutes?: number;
  requestId?: string;
}): Promise<{ hold: InventoryHold; quote: Awaited<ReturnType<typeof getPricingQuote>> }> {
  // First sweep expired holds so freshly-released inventory is immediately bookable
  await sweepExpiredHolds();

  const room = store.roomTypes.get(params.roomTypeId);
  if (!room) throw new AppError(404, 'ROOM_TYPE_NOT_FOUND', 'Room type not found');
  const property = store.properties.get(room.propertyId);
  if (!property) throw new AppError(404, 'PROPERTY_NOT_FOUND', 'Property not found');
  const ratePlan = store.ratePlans.get(params.ratePlanId);
  if (!ratePlan || ratePlan.roomTypeId !== room.id) {
    throw new AppError(400, 'INVALID_RATE_PLAN', 'Rate plan does not belong to this room type');
  }

  let dates: string[];
  try {
    dates = enumerateStayDates(params.checkIn, params.checkOut);
  } catch (err) {
    throw new AppError(400, 'INVALID_DATES', (err as Error).message);
  }

  if (dates.length < ratePlan.minNights) {
    throw new AppError(
      400,
      'MIN_NIGHTS_NOT_MET',
      `Selected rate plan requires at least ${ratePlan.minNights} night(s).`
    );
  }

  if (params.guestsCount > params.roomsCount * room.maxOccupancy) {
    throw new AppError(
      400,
      'CAPACITY_EXCEEDED',
      `Guests (${params.guestsCount}) exceed room capacity (${params.roomsCount * room.maxOccupancy}).`
    );
  }

  const quote = await getPricingQuote({
    baseNightlyRate: room.basePrice,
    currency: room.currency,
    checkIn: params.checkIn,
    checkOut: params.checkOut,
    roomsCount: params.roomsCount,
    guestsCount: params.guestsCount,
    maxOccupancyPerRoom: room.maxOccupancy,
    ratePlanMultiplier: ratePlan.multiplier,
    ratePlanDiscountPercent: ratePlan.discountPercent,
    countryCode: property.countryCode,
  });

  const hold = await store.mutex.runExclusive(() => {
    // Idempotency check
    if (params.idempotencyKey) {
      for (const existing of store.holds.values()) {
        if (existing.idempotencyKey === params.idempotencyKey && existing.userId === params.userId) {
          return existing;
        }
      }
    }

    const rows = getOrAssertInventoryRows(room.id, dates);
    // All-or-nothing check across every night in [checkIn, checkOut)
    for (const row of rows) {
      if (row.isClosed || row.availableUnits < params.roomsCount) {
        metrics.inventoryConflictsTotal++;
        throw new AppError(
          409,
          'INVENTORY_UNAVAILABLE',
          `Insufficient room availability on ${row.date}. Available: ${row.availableUnits}, requested: ${params.roomsCount}.`
        );
      }
    }

    // Reserve units into held_units atomically
    for (const row of rows) {
      row.availableUnits -= params.roomsCount;
      row.heldUnits += params.roomsCount;
      if (row.availableUnits + row.heldUnits + row.reservedUnits !== row.totalUnits) {
        throw new AppError(500, 'INVENTORY_INVARIANT_VIOLATION', 'Inventory conservation check failed');
      }
    }

    const now = new Date();
    const ttl = params.ttlMinutes ?? config.holdTtlMinutes;
    const expiresAt = new Date(now.getTime() + ttl * 60 * 1000).toISOString();

    const created: InventoryHold = {
      id: crypto.randomUUID(),
      userId: params.userId,
      propertyId: property.id,
      roomTypeId: room.id,
      ratePlanId: ratePlan.id,
      checkIn: params.checkIn,
      checkOut: params.checkOut,
      roomsCount: params.roomsCount,
      guestsCount: params.guestsCount,
      status: 'ACTIVE',
      expiresAt,
      idempotencyKey: params.idempotencyKey,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };
    store.holds.set(created.id, created);
    metrics.holdsCreatedTotal++;

    store.recordAudit({
      actorUserId: params.userId,
      entityType: 'inventory_hold',
      entityId: created.id,
      action: 'hold.created',
      requestId: params.requestId,
      metadata: {
        roomTypeId: room.id,
        checkIn: params.checkIn,
        checkOut: params.checkOut,
        roomsCount: params.roomsCount,
        expiresAt,
      },
    });

    return created;
  });

  return { hold, quote };
}

export async function createReservationFromHold(params: {
  userId: string;
  holdId: string;
  guests: GuestInfo[];
  promoCode?: string;
  specialRequests?: string;
  idempotencyKey?: string;
  requestId?: string;
}): Promise<{ reservation: Reservation; payment: PaymentRecord }> {
  await sweepExpiredHolds();

  const holdSnapshot = store.holds.get(params.holdId);
  if (!holdSnapshot) throw new AppError(404, 'HOLD_NOT_FOUND', 'Inventory hold not found');
  if (holdSnapshot.userId !== params.userId) {
    throw new AppError(403, 'FORBIDDEN', 'You do not own this inventory hold');
  }

  const room = store.roomTypes.get(holdSnapshot.roomTypeId)!;
  const property = store.properties.get(holdSnapshot.propertyId)!;
  const ratePlan = store.ratePlans.get(holdSnapshot.ratePlanId)!;

  const quote = await getPricingQuote({
    baseNightlyRate: room.basePrice,
    currency: room.currency,
    checkIn: holdSnapshot.checkIn,
    checkOut: holdSnapshot.checkOut,
    roomsCount: holdSnapshot.roomsCount,
    guestsCount: holdSnapshot.guestsCount,
    maxOccupancyPerRoom: room.maxOccupancy,
    ratePlanMultiplier: ratePlan.multiplier,
    ratePlanDiscountPercent: ratePlan.discountPercent,
    countryCode: property.countryCode,
    promoCode: params.promoCode,
  });

  return store.mutex.runExclusive(() => {
    if (params.idempotencyKey) {
      for (const r of store.reservations.values()) {
        if (r.idempotencyKey === params.idempotencyKey && r.userId === params.userId) {
          const existingPay = [...store.payments.values()].find((p) => p.reservationId === r.id)!;
          return { reservation: r, payment: existingPay };
        }
      }
    }

    const hold = store.holds.get(params.holdId)!;
    if (hold.status === 'EXPIRED' || new Date(hold.expiresAt).getTime() <= Date.now()) {
      throw new AppError(409, 'HOLD_EXPIRED', 'Inventory hold has expired. Please start a new search.');
    }
    if (hold.status !== 'ACTIVE') {
      throw new AppError(409, 'HOLD_NOT_ACTIVE', `Inventory hold is ${hold.status} and cannot be converted.`);
    }

    const now = new Date().toISOString();
    const reservation: Reservation = {
      id: crypto.randomUUID(),
      bookingReference: generateBookingReference(),
      holdId: hold.id,
      userId: params.userId,
      propertyId: property.id,
      roomTypeId: room.id,
      ratePlanId: ratePlan.id,
      checkIn: hold.checkIn,
      checkOut: hold.checkOut,
      nights: quote.nights,
      roomsCount: hold.roomsCount,
      guestsCount: hold.guestsCount,
      currency: quote.currency,
      subtotalAmount: quote.subtotalBeforeDiscount,
      discountAmount: quote.totalDiscount,
      taxAmount: quote.taxAmount,
      totalAmount: quote.totalAmount,
      cancellationFee: 0,
      refundAmount: 0,
      status: 'PENDING_PAYMENT',
      guests: params.guests,
      specialRequests: params.specialRequests,
      idempotencyKey: params.idempotencyKey,
      createdAt: now,
      updatedAt: now,
    };

    const payment: PaymentRecord = {
      id: crypto.randomUUID(),
      reservationId: reservation.id,
      provider: 'sandbox',
      providerIntentId: `pi_sbx_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
      amount: reservation.totalAmount,
      currency: reservation.currency,
      status: 'INITIATED',
      idempotencyKey: params.idempotencyKey ? `pay_${params.idempotencyKey}` : undefined,
      createdAt: now,
      updatedAt: now,
    };

    store.reservations.set(reservation.id, reservation);
    store.payments.set(payment.id, payment);

    store.recordAudit({
      actorUserId: params.userId,
      entityType: 'reservation',
      entityId: reservation.id,
      action: 'reservation.pending_payment',
      requestId: params.requestId,
      metadata: {
        bookingReference: reservation.bookingReference,
        totalAmount: reservation.totalAmount,
        providerIntentId: payment.providerIntentId,
      },
    });

    return { reservation, payment };
  });
}

export async function processPaymentOutcome(params: {
  providerIntentId: string;
  outcome: 'succeeded' | 'failed';
  failureReason?: string;
  providerEventId: string;
  signature?: string;
  rawPayload?: string;
  skipSignatureCheck?: boolean;
  requestId?: string;
}): Promise<{ reservation: Reservation; payment: PaymentRecord; duplicate: boolean }> {
  if (!params.skipSignatureCheck && params.rawPayload !== undefined) {
    const valid = verifyWebhookSignature(params.rawPayload, params.signature);
    if (!valid) {
      throw new AppError(401, 'INVALID_WEBHOOK_SIGNATURE', 'Webhook HMAC signature verification failed');
    }
  }

  return store.mutex.runExclusive(() => {
    // Duplicate webhook event protection
    const existingEvent = store.webhookEvents.get(params.providerEventId);
    if (existingEvent) {
      metrics.duplicateWebhooksIgnoredTotal++;
      const payment = [...store.payments.values()].find((p) => p.providerIntentId === params.providerIntentId)!;
      const reservation = store.reservations.get(payment.reservationId)!;
      return { reservation, payment, duplicate: true };
    }

    const payment = [...store.payments.values()].find((p) => p.providerIntentId === params.providerIntentId);
    if (!payment) {
      throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment intent not found');
    }
    const reservation = store.reservations.get(payment.reservationId);
    if (!reservation) {
      throw new AppError(404, 'RESERVATION_NOT_FOUND', 'Associated reservation not found');
    }
    const hold = reservation.holdId ? store.holds.get(reservation.holdId) : undefined;
    const now = new Date().toISOString();

    store.webhookEvents.set(params.providerEventId, {
      id: crypto.randomUUID(),
      provider: 'sandbox',
      providerEventId: params.providerEventId,
      eventType: params.outcome === 'succeeded' ? 'payment.succeeded' : 'payment.failed',
      payloadSha256: sha256(params.rawPayload ?? params.providerEventId),
      signatureValid: true,
      processedAt: now,
      receivedAt: now,
    });

    if (params.outcome === 'succeeded') {
      if (reservation.status === 'CONFIRMED') {
        return { reservation, payment, duplicate: true };
      }
      if (hold && hold.status !== 'ACTIVE') {
        throw new AppError(
          409,
          'HOLD_ALREADY_RELEASED',
          'Payment succeeded after hold expired; manual reconciliation required.'
        );
      }

      // Move held_units -> reserved_units atomically
      const dates = enumerateStayDates(reservation.checkIn, reservation.checkOut);
      for (const d of dates) {
        const row = store.inventory.get(store.invKey(reservation.roomTypeId, d))!;
        const move = Math.min(row.heldUnits, reservation.roomsCount);
        row.heldUnits -= move;
        row.reservedUnits += move;
      }

      if (hold) {
        hold.status = 'CONVERTED';
        hold.updatedAt = now;
      }
      payment.status = 'SUCCEEDED';
      payment.updatedAt = now;
      reservation.status = 'CONFIRMED';
      reservation.updatedAt = now;
      metrics.reservationsConfirmedTotal++;

      const prop = store.properties.get(reservation.propertyId);
      enqueueNotification(
        reservation.userId,
        reservation.id,
        'booking_confirmed',
        `Booking Confirmed: ${reservation.bookingReference}`,
        `Your stay at ${prop?.name ?? 'TripSphere Property'} (${reservation.checkIn} to ${reservation.checkOut}) is confirmed.`
      );
      store.recordAudit({
        actorUserId: reservation.userId,
        entityType: 'reservation',
        entityId: reservation.id,
        action: 'reservation.confirmed',
        requestId: params.requestId,
        metadata: { bookingReference: reservation.bookingReference, paymentId: payment.id },
      });
    } else {
      // Payment failure NEVER leaves a confirmed booking; release hold immediately
      if (hold && hold.status === 'ACTIVE') {
        releaseHoldUnitsLocked(hold);
        hold.status = 'RELEASED';
        hold.updatedAt = now;
      }
      payment.status = 'FAILED';
      payment.failureReason = params.failureReason ?? 'Sandbox card declined';
      payment.updatedAt = now;
      reservation.status = 'PAYMENT_FAILED';
      reservation.updatedAt = now;
      metrics.paymentFailuresTotal++;

      enqueueNotification(
        reservation.userId,
        reservation.id,
        'payment_failed',
        `Payment Failed: ${reservation.bookingReference}`,
        `Your payment could not be processed (${payment.failureReason}). Your inventory hold has been released.`
      );
      store.recordAudit({
        actorUserId: reservation.userId,
        entityType: 'reservation',
        entityId: reservation.id,
        action: 'reservation.payment_failed',
        requestId: params.requestId,
        metadata: { reason: payment.failureReason },
      });
    }

    return { reservation, payment, duplicate: false };
  });
}

export async function cancelReservation(params: {
  reservationId: string;
  actorUserId: string;
  actorRole: string;
  reason: string;
  requestId?: string;
}): Promise<{ reservation: Reservation; refund?: RefundRecord; feeRationale: string }> {
  const resSnap = store.reservations.get(params.reservationId);
  if (!resSnap) throw new AppError(404, 'RESERVATION_NOT_FOUND', 'Reservation not found');

  const isPrivileged = params.actorRole === 'admin' || params.actorRole === 'support_agent';
  const property = store.properties.get(resSnap.propertyId)!;
  const isPropertyManager = params.actorRole === 'property_manager' && property.managerId === params.actorUserId;
  if (resSnap.userId !== params.actorUserId && !isPrivileged && !isPropertyManager) {
    throw new AppError(403, 'FORBIDDEN', 'You are not authorized to cancel this reservation');
  }

  if (resSnap.status === 'CANCELLED' || resSnap.status === 'REFUNDED') {
    throw new AppError(409, 'ALREADY_CANCELLED', 'Reservation is already cancelled');
  }
  if (resSnap.status === 'PAYMENT_FAILED') {
    throw new AppError(409, 'CANNOT_CANCEL_FAILED_BOOKING', 'Payment-failed bookings cannot be cancelled');
  }

  const ratePlan = store.ratePlans.get(resSnap.ratePlanId);
  const policyCode = ratePlan && !ratePlan.isRefundable ? 'STRICT_NONREF' : property.cancellationPolicyCode;
  const hrsBefore = hoursUntilCheckIn(resSnap.checkIn);
  const feeCalc = await getCancellationFee(
    resSnap.status === 'CONFIRMED' ? resSnap.totalAmount : 0,
    resSnap.currency,
    policyCode,
    hrsBefore
  );

  return store.mutex.runExclusive(() => {
    const reservation = store.reservations.get(params.reservationId)!;
    const now = new Date().toISOString();
    const dates = enumerateStayDates(reservation.checkIn, reservation.checkOut);

    if (reservation.status === 'CONFIRMED') {
      for (const d of dates) {
        const row = store.inventory.get(store.invKey(reservation.roomTypeId, d))!;
        const restore = Math.min(row.reservedUnits, reservation.roomsCount);
        row.reservedUnits -= restore;
        row.availableUnits += restore;
      }
    } else if (reservation.status === 'PENDING_PAYMENT' && reservation.holdId) {
      const hold = store.holds.get(reservation.holdId);
      if (hold && hold.status === 'ACTIVE') {
        releaseHoldUnitsLocked(hold);
        hold.status = 'RELEASED';
        hold.updatedAt = now;
      }
    }

    reservation.cancellationFee = feeCalc.cancellationFee;
    reservation.refundAmount = feeCalc.refundAmount;
    reservation.cancelledAt = now;
    reservation.cancellationReason = params.reason;
    reservation.status = feeCalc.refundAmount > 0 ? 'REFUNDED' : 'CANCELLED';
    reservation.updatedAt = now;
    metrics.reservationsCancelledTotal++;

    let refund: RefundRecord | undefined;
    if (feeCalc.refundAmount > 0) {
      const payment = [...store.payments.values()].find(
        (p) => p.reservationId === reservation.id && p.status === 'SUCCEEDED'
      );
      if (payment) {
        payment.status = 'REFUNDED';
        payment.updatedAt = now;
        refund = {
          id: crypto.randomUUID(),
          paymentId: payment.id,
          reservationId: reservation.id,
          providerRefundId: `re_sbx_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
          amount: roundMoney(feeCalc.refundAmount),
          currency: reservation.currency,
          reason: params.reason,
          status: 'PROCESSED',
          createdAt: now,
        };
        store.refunds.set(refund.id, refund);
      }
    }

    enqueueNotification(
      reservation.userId,
      reservation.id,
      'booking_cancelled',
      `Booking Cancelled: ${reservation.bookingReference}`,
      `Cancelled per ${policyCode}. Fee: $${feeCalc.cancellationFee.toFixed(2)}, Refund: $${feeCalc.refundAmount.toFixed(2)}.`
    );
    store.recordAudit({
      actorUserId: params.actorUserId,
      entityType: 'reservation',
      entityId: reservation.id,
      action: 'reservation.cancelled',
      requestId: params.requestId,
      metadata: {
        policyCode,
        cancellationFee: feeCalc.cancellationFee,
        refundAmount: feeCalc.refundAmount,
      },
    });

    return { reservation, refund, feeRationale: feeCalc.rationale };
  });
}
