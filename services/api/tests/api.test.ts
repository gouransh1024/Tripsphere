import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { computeWebhookSignature } from '../src/security';
import { store } from '../src/store';
import { addDays, todayIsoDate } from '../src/utils/dates';

const app = createApp();

async function login(email: string, password: string) {
  const res = await request(app).post('/api/v1/auth/login').send({ email, password });
  expect(res.status).toBe(200);
  return res.body as { accessToken: string; refreshToken: string; user: { id: string; role: string } };
}

describe('TripSphere Booking API — Full Verification Suite', () => {
  beforeEach(() => {
    store.reset();
  });

  it('health, readiness, and metrics endpoints respond safely', async () => {
    const health = await request(app).get('/health');
    expect(health.status).toBe(200);
    expect(health.body.status).toBe('ok');
    expect(health.headers['x-request-id']).toBeDefined();

    const ready = await request(app).get('/ready');
    expect(ready.status).toBe(200);
    expect(ready.body.propertiesCount).toBeGreaterThanOrEqual(6);

    const metrics = await request(app).get('/metrics');
    expect(metrics.status).toBe(200);
    expect(metrics.text).toContain('tripsphere_http_requests_total');
  });

  it('handles registration, login, refresh rotation, and blocks revoked tokens', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      email: 'newguest@tripsphere.demo',
      password: 'StrongPassword9!',
      fullName: 'Rohan Nair',
    });
    expect(reg.status).toBe(201);
    expect(reg.body.user.passwordHash).toBeUndefined();

    const firstRefresh = reg.body.refreshToken as string;
    const rotated = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: firstRefresh });
    expect(rotated.status).toBe(200);
    expect(rotated.body.refreshToken).not.toBe(firstRefresh);

    // Replaying the rotated refresh token must fail
    const replay = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: firstRefresh });
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe('REFRESH_TOKEN_REVOKED');
  });

  it('prevents double booking under 5 simultaneous requests for the last room', async () => {
    const t1 = await login('traveler@tripsphere.demo', 'Traveler123!');
    const t2 = await login('maya@tripsphere.demo', 'Traveler123!');
    const checkIn = addDays(todayIsoDate(), 14);
    const checkOut = addDays(todayIsoDate(), 17);

    // Bamboo Pavilion Reserve has totalUnits === 1
    const payload = {
      roomTypeId: 'rt-kyoto-pavilion',
      ratePlanId: 'rp-rt-kyoto-pavilion-flex',
      checkIn,
      checkOut,
      roomsCount: 1,
      guestsCount: 2,
    };

    const attempts = await Promise.all([
      request(app).post('/api/v1/holds').set('Authorization', `Bearer ${t1.accessToken}`).send(payload),
      request(app).post('/api/v1/holds').set('Authorization', `Bearer ${t2.accessToken}`).send(payload),
      request(app).post('/api/v1/holds').set('Authorization', `Bearer ${t1.accessToken}`).send(payload),
      request(app).post('/api/v1/holds').set('Authorization', `Bearer ${t2.accessToken}`).send(payload),
      request(app).post('/api/v1/holds').set('Authorization', `Bearer ${t1.accessToken}`).send(payload),
    ]);

    const successes = attempts.filter((r) => r.status === 201);
    const conflicts = attempts.filter((r) => r.status === 409);

    expect(successes).toHaveLength(1);
    expect(conflicts).toHaveLength(4);
    expect(conflicts[0].body.error.code).toBe('INVENTORY_UNAVAILABLE');
  });

  it('releases inventory when an active hold expires', async () => {
    const t1 = await login('traveler@tripsphere.demo', 'Traveler123!');
    const checkIn = addDays(todayIsoDate(), 20);
    const checkOut = addDays(todayIsoDate(), 22);

    const holdRes = await request(app)
      .post('/api/v1/holds')
      .set('Authorization', `Bearer ${t1.accessToken}`)
      .send({
        roomTypeId: 'rt-kyoto-pavilion',
        ratePlanId: 'rp-rt-kyoto-pavilion-flex',
        checkIn,
        checkOut,
        roomsCount: 1,
        guestsCount: 2,
      });
    expect(holdRes.status).toBe(201);
    const holdId = holdRes.body.hold.id as string;

    // Confirm room is unavailable while held
    const invDuring = store.inventory.get(store.invKey('rt-kyoto-pavilion', checkIn))!;
    expect(invDuring.availableUnits).toBe(0);
    expect(invDuring.heldUnits).toBe(1);

    // Backdate expiry to simulate TTL expiration
    store.holds.get(holdId)!.expiresAt = new Date(Date.now() - 5000).toISOString();

    const sweep = await request(app).post('/api/v1/holds/sweep-expired');
    expect(sweep.status).toBe(200);
    expect(sweep.body.expiredCount).toBe(1);

    const invAfter = store.inventory.get(store.invKey('rt-kyoto-pavilion', checkIn))!;
    expect(invAfter.availableUnits).toBe(1);
    expect(invAfter.heldUnits).toBe(0);
  });

  it('payment failure never leaves a confirmed booking and releases inventory', async () => {
    const t1 = await login('traveler@tripsphere.demo', 'Traveler123!');
    const checkIn = addDays(todayIsoDate(), 12);
    const checkOut = addDays(todayIsoDate(), 14);

    const holdRes = await request(app)
      .post('/api/v1/holds')
      .set('Authorization', `Bearer ${t1.accessToken}`)
      .send({
        roomTypeId: 'rt-kyoto-pavilion',
        ratePlanId: 'rp-rt-kyoto-pavilion-flex',
        checkIn,
        checkOut,
        roomsCount: 1,
        guestsCount: 2,
      });
    const bookRes = await request(app)
      .post('/api/v1/reservations')
      .set('Authorization', `Bearer ${t1.accessToken}`)
      .send({
        holdId: holdRes.body.hold.id,
        guests: [{ fullName: 'Aarav Mehta', email: 'traveler@tripsphere.demo', isPrimary: true }],
      });
    expect(bookRes.status).toBe(201);
    expect(bookRes.body.reservation.status).toBe('PENDING_PAYMENT');

    const failPay = await request(app)
      .post('/api/v1/payments/sandbox/complete')
      .set('Authorization', `Bearer ${t1.accessToken}`)
      .send({
        providerIntentId: bookRes.body.payment.providerIntentId,
        outcome: 'failed',
        failureReason: 'Insufficient funds (sandbox)',
      });
    expect(failPay.status).toBe(200);
    expect(failPay.body.reservation.status).toBe('PAYMENT_FAILED');

    const invAfter = store.inventory.get(store.invKey('rt-kyoto-pavilion', checkIn))!;
    expect(invAfter.availableUnits).toBe(1);
    expect(invAfter.heldUnits).toBe(0);
    expect(invAfter.reservedUnits).toBe(0);
  });

  it('verifies HMAC webhook signatures and ignores duplicate callbacks idempotently', async () => {
    const t1 = await login('traveler@tripsphere.demo', 'Traveler123!');
    const checkIn = addDays(todayIsoDate(), 18);
    const checkOut = addDays(todayIsoDate(), 21);

    const holdRes = await request(app)
      .post('/api/v1/holds')
      .set('Authorization', `Bearer ${t1.accessToken}`)
      .send({
        roomTypeId: 'rt-olivo-courtyard',
        ratePlanId: 'rp-rt-olivo-courtyard-flex',
        checkIn,
        checkOut,
        roomsCount: 1,
        guestsCount: 2,
      });
    const bookRes = await request(app)
      .post('/api/v1/reservations')
      .set('Authorization', `Bearer ${t1.accessToken}`)
      .send({
        holdId: holdRes.body.hold.id,
        guests: [{ fullName: 'Aarav Mehta', isPrimary: true }],
      });

    const eventBody = {
      eventId: 'evt_unique_1001',
      providerIntentId: bookRes.body.payment.providerIntentId,
      outcome: 'succeeded',
    };
    const raw = JSON.stringify(eventBody);
    const validSig = computeWebhookSignature(raw);

    // Invalid signature must be rejected
    const bad = await request(app)
      .post('/api/v1/payments/webhook')
      .set('content-type', 'application/json')
      .set('x-tripsphere-signature', 'deadbeef')
      .send(raw);
    expect(bad.status).toBe(401);

    // Valid signature succeeds
    const good = await request(app)
      .post('/api/v1/payments/webhook')
      .set('content-type', 'application/json')
      .set('x-tripsphere-signature', validSig)
      .send(raw);
    expect(good.status).toBe(200);
    expect(good.body.reservation.status).toBe('CONFIRMED');
    expect(good.body.duplicate).toBe(false);

    // Duplicate callback is safely ignored
    const dup = await request(app)
      .post('/api/v1/payments/webhook')
      .set('content-type', 'application/json')
      .set('x-tripsphere-signature', validSig)
      .send(raw);
    expect(dup.status).toBe(200);
    expect(dup.body.duplicate).toBe(true);
  });

  it('enforces RBAC, ownership isolation, and cancellation refund rules', async () => {
    const t1 = await login('traveler@tripsphere.demo', 'Traveler123!');
    const t2 = await login('maya@tripsphere.demo', 'Traveler123!');
    const mgr = await login('manager@tripsphere.demo', 'Manager123!');

    // Traveler cannot access manager overview
    const forbiddenMgr = await request(app)
      .get('/api/v1/manager/overview')
      .set('Authorization', `Bearer ${t1.accessToken}`);
    expect(forbiddenMgr.status).toBe(403);

    // Manager can access overview
    const okMgr = await request(app)
      .get('/api/v1/manager/overview')
      .set('Authorization', `Bearer ${mgr.accessToken}`);
    expect(okMgr.status).toBe(200);
    expect(okMgr.body.stats.managedProperties).toBeGreaterThanOrEqual(6);

    // Traveler 1 books a flexible stay 15 days out -> 100% free refund
    const checkIn = addDays(todayIsoDate(), 15);
    const checkOut = addDays(todayIsoDate(), 18);
    const hold = await request(app)
      .post('/api/v1/holds')
      .set('Authorization', `Bearer ${t1.accessToken}`)
      .send({
        roomTypeId: 'rt-olivo-courtyard',
        ratePlanId: 'rp-rt-olivo-courtyard-flex',
        checkIn,
        checkOut,
        roomsCount: 1,
        guestsCount: 2,
      });
    const book = await request(app)
      .post('/api/v1/reservations')
      .set('Authorization', `Bearer ${t1.accessToken}`)
      .send({
        holdId: hold.body.hold.id,
        guests: [{ fullName: 'Aarav Mehta', isPrimary: true }],
      });
    await request(app)
      .post('/api/v1/payments/sandbox/complete')
      .set('Authorization', `Bearer ${t1.accessToken}`)
      .send({ providerIntentId: book.body.payment.providerIntentId, outcome: 'succeeded' });

    // Traveler 2 CANNOT read or cancel Traveler 1's booking
    const otherRead = await request(app)
      .get(`/api/v1/reservations/${book.body.reservation.id}`)
      .set('Authorization', `Bearer ${t2.accessToken}`);
    expect(otherRead.status).toBe(403);

    const otherCancel = await request(app)
      .post(`/api/v1/reservations/${book.body.reservation.id}/cancel`)
      .set('Authorization', `Bearer ${t2.accessToken}`)
      .send({ reason: 'Unauthorized attempt' });
    expect(otherCancel.status).toBe(403);

    // Traveler 1 cancels -> REFUNDED full amount and inventory restored
    const cancelRes = await request(app)
      .post(`/api/v1/reservations/${book.body.reservation.id}/cancel`)
      .set('Authorization', `Bearer ${t1.accessToken}`)
      .send({ reason: 'Plans changed' });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.reservation.status).toBe('REFUNDED');
    expect(cancelRes.body.reservation.refundAmount).toBe(book.body.reservation.totalAmount);
    expect(cancelRes.body.reservation.cancellationFee).toBe(0);
    expect(cancelRes.body.refund).toBeDefined();
  });

  it('rejects invalid date ranges and capacity overflow', async () => {
    const t1 = await login('traveler@tripsphere.demo', 'Traveler123!');
    const sameDay = addDays(todayIsoDate(), 10);

    const badDate = await request(app)
      .post('/api/v1/holds')
      .set('Authorization', `Bearer ${t1.accessToken}`)
      .send({
        roomTypeId: 'rt-olivo-courtyard',
        ratePlanId: 'rp-rt-olivo-courtyard-flex',
        checkIn: sameDay,
        checkOut: sameDay,
        roomsCount: 1,
        guestsCount: 2,
      });
    expect(badDate.status).toBe(400);

    const overCap = await request(app)
      .post('/api/v1/holds')
      .set('Authorization', `Bearer ${t1.accessToken}`)
      .send({
        roomTypeId: 'rt-edinburgh-salon',
        ratePlanId: 'rp-rt-edinburgh-salon-flex',
        checkIn: addDays(todayIsoDate(), 10),
        checkOut: addDays(todayIsoDate(), 12),
        roomsCount: 1,
        guestsCount: 5,
      });
    expect(overCap.status).toBe(400);
    expect(overCap.body.error.code).toBe('CAPACITY_EXCEEDED');
  });
});
