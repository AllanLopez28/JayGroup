import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import {
  approveBooking,
  cancelBookingByResident,
  declineBooking,
  refundKeyRequest,
  releaseExpiredAuthorizations,
} from "@/lib/payments/actions";
import {
  computeApprovalDeadlineIso,
  syncCheckout,
} from "@/lib/payments/fulfillment";
import {
  MockGateway,
  completeMockCheckoutSession,
  resetMockGatewayStore,
} from "@/lib/payments/mock-gateway";
import {
  priceBooking,
  priceExtraKey,
  refundForCancellation,
} from "@/lib/payments/pricing";
import {
  checkCheckoutRateLimit,
  resetCheckoutRateLimit,
} from "@/lib/payments/rate-limit";
import {
  OptimisticConcurrencyError,
  getPaymentRepository,
} from "@/lib/payments/repository";
import { getPortalRepository } from "@/lib/portal/repository";
import { createAdminSeed } from "@/lib/data/admin-demo";
import { pricingCatalogFromState } from "@/lib/payments/pricing";

// Prices come from the (seeded) database state, never from constants.
const catalog = pricingCatalogFromState(createAdminSeed(), "the-fleet");
const LOUNGE_TERMS = { freeCancellationDays: 10, lateCancellationFeeCents: 20000 };
const LOUNGE_QUOTE = {
  pricingVersion: 1,
  hourlyRateCents: 25000,
  hours: 3,
  rentalCents: 75000,
  cleaningCents: 15000,
  totalCents: 90000,
  ...LOUNGE_TERMS,
};

describe("payments pricing (pure functions)", () => {
  it("prices extra keys from the policies ($25/key, max 4)", () => {
    const res = priceExtraKey("apartment", 3, catalog);
    assert.equal(res.unitAmountCents, 2500);
    assert.equal(res.totalCents, 7500);
    assert.equal(res.lineItems.length, 1);
    assert.equal(res.lineItems[0].label, "Extra key — Apartment key");
    assert.equal(res.lineItems[0].quantity, 3);
  });

  it("rejects invalid key types and out-of-range quantities", () => {
    assert.throws(() => priceExtraKey("penthouse-master", 1, catalog));
    assert.throws(() => priceExtraKey("fob", 0, catalog));
    assert.throws(() => priceExtraKey("fob", 5, catalog));
    assert.throws(() => priceExtraKey("fob", 1.5, catalog));
  });

  it("prices Resident Lounge bookings (hourly rental + cleaning fee)", () => {
    const res = priceBooking("resident-lounge", 3, catalog, {
      dateIso: "2026-12-10",
      startHour: 18,
    });
    assert.equal(res.rentalCents, 75000);
    assert.equal(res.cleaningCents, 15000);
    assert.equal(res.totalCents, 90000);
    assert.equal(res.lineItems.length, 2);
    assert.match(res.lineItems[0].label, /Resident lounge — Dec 10, 2026/);
    assert.equal(res.lineItems[1].label, "Cleaning fee");
    assert.equal(res.lineItems[1].unitAmountCents, 15000);

    const fiveHours = priceBooking("resident-lounge", 5, catalog);
    assert.equal(fiveHours.totalCents, 140000);
  });

  it("rejects free spaces or durations below minimum", () => {
    assert.throws(() => priceBooking("rooftop-terrace", 3, catalog));
    assert.throws(() => priceBooking("resident-lounge", 2, catalog));
  });

  it("calculates cancellation refunds using space pricing rules (10 days / $200)", () => {
    const booking = {
      eventDateIso: "2026-12-20",
      totalCents: 90000,
      ...LOUNGE_TERMS,
    };

    const twelveDaysBefore = refundForCancellation(booking, "2026-12-08");
    assert.equal(twelveDaysBefore.isFullRefund, true);
    assert.equal(twelveDaysBefore.refundCents, 90000);
    assert.equal(twelveDaysBefore.retainedFeeCents, 0);

    const exactlyTenDaysBefore = refundForCancellation(booking, "2026-12-10");
    assert.equal(exactlyTenDaysBefore.isFullRefund, true);
    assert.equal(exactlyTenDaysBefore.refundCents, 90000);

    const nineDaysBefore = refundForCancellation(booking, "2026-12-11");
    assert.equal(nineDaysBefore.isFullRefund, false);
    assert.equal(nineDaysBefore.retainedFeeCents, 20000);
    assert.equal(nineDaysBefore.refundCents, 70000);

    const sameDay = refundForCancellation(booking, "2026-12-20");
    assert.equal(sameDay.isFullRefund, false);
    assert.equal(sameDay.refundCents, 70000);
  });
});

describe("approval deadline & rate limit & optimistic concurrency", () => {
  beforeEach(async () => {
    await getPaymentRepository().reset();
    await getPortalRepository().reset();
    await resetMockGatewayStore();
    resetCheckoutRateLimit();
  });

  it("computes approvalDeadline as min(captureBefore - 1d, createdAt + BOOKING_APPROVAL_DAYS)", () => {
    const createdAt = "2026-12-01T12:00:00.000Z";
    const captureBefore7d = "2026-12-08T12:00:00.000Z";
    // min(Dec 7, Dec 6) = Dec 6
    assert.equal(
      computeApprovalDeadlineIso(createdAt, captureBefore7d, 5),
      "2026-12-06T12:00:00.000Z"
    );

    const captureBefore4d = "2026-12-05T12:00:00.000Z";
    // min(Dec 4, Dec 6) = Dec 4
    assert.equal(
      computeApprovalDeadlineIso(createdAt, captureBefore4d, 5),
      "2026-12-04T12:00:00.000Z"
    );
  });

  it("enforces max 5 checkouts per resident every 10 minutes", () => {
    const t0 = 1_700_000_000_000;
    for (let i = 0; i < 5; i += 1) {
      assert.equal(checkCheckoutRateLimit("dr", t0 + i * 1000).allowed, true);
    }
    const blocked = checkCheckoutRateLimit("dr", t0 + 10_000);
    assert.equal(blocked.allowed, false);

    // After 10 minutes + 1s, allowed again
    assert.equal(
      checkCheckoutRateLimit("dr", t0 + 10 * 60 * 1000 + 1000).allowed,
      true
    );
  });

  it("rejects stale payment updates via optimistic version check", async () => {
    const repo = getPaymentRepository();
    const nowIso = new Date().toISOString();
    const created = await repo.create({
      id: "pay_1",
      purpose: "extra_key",
      requestId: "req_1",
      residentId: "dr",
      unitLabel: "Unit 14C",
      amountCents: 2500,
      currency: "usd",
      lineItems: [{ label: "Extra key — Apartment key", unitAmountCents: 2500, quantity: 1 }],
      status: "pending_payment",
      refundedCents: 0,
      version: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
      events: [],
    });

    await repo.update(created.id, 1, (cur) => ({ ...cur, status: "paid" }));
    await assert.rejects(
      () => repo.update(created.id, 1, (cur) => ({ ...cur, status: "expired" })),
      OptimisticConcurrencyError
    );
  });
});

describe("fulfillment & staff/resident actions (MockGateway)", () => {
  const gateway = new MockGateway();

  beforeEach(async () => {
    await getPaymentRepository().reset();
    await getPortalRepository().reset();
    await resetMockGatewayStore();
    resetCheckoutRateLimit();
  });

  it("syncs Extra Key payment idempotently and supports full refund", async () => {
    const paymentRepo = getPaymentRepository();
    const portalRepo = getPortalRepository();
    const nowIso = new Date().toISOString();

    await portalRepo.addRequest({
      id: "req_key_1",
      kind: "key",
      residentId: "dr",
      paymentId: "pay_key_1",
      title: "2 × Apartment key",
      meta: "Payment pending",
      status: "Payment pending",
      lifecycleStatus: "pending_payment",
      feeCents: 5000,
      createdAtIso: nowIso,
    });

    const payment = await paymentRepo.create({
      id: "pay_key_1",
      purpose: "extra_key",
      requestId: "req_key_1",
      residentId: "dr",
      unitLabel: "Unit 14C",
      amountCents: 5000,
      currency: "usd",
      lineItems: [{ label: "Extra key — Apartment key", unitAmountCents: 2500, quantity: 2 }],
      status: "pending_payment",
      refundedCents: 0,
      version: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
      events: [],
    });

    const created = await gateway.createCheckout({
      payment,
      customerEmail: "daniel.reyes@example.com",
      manualCapture: false,
      successPath: "/resident-portal/dashboard/extra-key",
      cancelPath: "/resident-portal/dashboard/extra-key",
      idempotencyKey: "checkout:pay_key_1",
    });

    await paymentRepo.update(payment.id, payment.version, (cur) => ({
      ...cur,
      checkoutSessionId: created.sessionId,
      checkoutUrl: created.url,
      checkoutExpiresAt: created.expiresAt,
    }));

    await completeMockCheckoutSession(created.sessionId, "pay");

    const first = await syncCheckout(created.sessionId, { gateway });
    assert.equal(first?.payment.status, "paid");
    assert.equal(first?.request?.lifecycleStatus, "paid_pending_pickup");
    assert.equal(first?.request?.status, "Paid");

    // Second sync must be idempotent
    const second = await syncCheckout(created.sessionId, { gateway });
    assert.equal(second?.changed, false);
    assert.equal(second?.payment.events.length, first?.payment.events.length);

    // Full refund
    const refunded = await refundKeyRequest("req_key_1", "staff:test", {
      gateway,
    });
    assert.equal(refunded.payment.status, "refunded");
    assert.equal(refunded.payment.refundedCents, 5000);
    assert.equal(refunded.request?.status, "Refunded");
  });

  it("handles Resident Lounge manual capture: authorize -> approve -> resident cancel partial refund", async () => {
    const paymentRepo = getPaymentRepository();
    const portalRepo = getPortalRepository();
    const nowIso = new Date().toISOString();

    await portalRepo.addRequest({
      id: "req_book_1",
      kind: "booking",
      residentId: "dr",
      paymentId: "pay_book_1",
      title: "Resident lounge · Thu, Dec 10 · 6:00 PM–9:00 PM",
      meta: "Requested",
      status: "Payment not completed",
      lifecycleStatus: "pending_payment",
      feeCents: 90000,
      spaceId: "resident-lounge",
      quote: LOUNGE_QUOTE,
      eventDateIso: "2026-12-10",
      startHour: 18,
      durationHours: 3,
      createdAtIso: nowIso,
    });

    const payment = await paymentRepo.create({
      id: "pay_book_1",
      purpose: "space_booking",
      requestId: "req_book_1",
      residentId: "dr",
      unitLabel: "Unit 14C",
      amountCents: 90000,
      currency: "usd",
      lineItems: priceBooking("resident-lounge", 3, catalog).lineItems,
      status: "pending_payment",
      refundedCents: 0,
      version: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
      events: [],
    });

    const created = await gateway.createCheckout({
      payment,
      customerEmail: "daniel.reyes@example.com",
      manualCapture: true,
      successPath: "/resident-portal/dashboard/amenities",
      cancelPath: "/resident-portal/dashboard/amenities",
      idempotencyKey: "checkout:pay_book_1",
    });

    await paymentRepo.update(payment.id, payment.version, (cur) => ({
      ...cur,
      checkoutSessionId: created.sessionId,
      checkoutUrl: created.url,
      checkoutExpiresAt: created.expiresAt,
    }));

    await completeMockCheckoutSession(created.sessionId, "pay");

    const synced = await syncCheckout(created.sessionId, {
      gateway,
      bookingApprovalDays: 5,
    });
    assert.equal(synced?.payment.status, "authorized");
    assert.ok(synced?.payment.approvalDeadline);
    assert.equal(synced?.request?.lifecycleStatus, "pending_approval");
    assert.equal(
      synced?.request?.status,
      "Card hold placed — awaiting approval"
    );

    const approved = await approveBooking("req_book_1", "staff:test", {
      gateway,
    });
    assert.equal(approved.payment.status, "captured");
    assert.equal(approved.request?.lifecycleStatus, "approved");
    assert.equal(approved.request?.status, "Approved — charged $900");

    // Wrong resident cannot cancel
    await assert.rejects(() =>
      cancelBookingByResident(
        "req_book_1",
        "other-resident",
        new Date("2026-12-05T15:00:00Z"),
        { gateway }
      )
    );

    // Resident cancels 5 days before event -> $700 refunded, $200 retained
    const cancelled = await cancelBookingByResident(
      "req_book_1",
      "dr",
      new Date("2026-12-05T15:00:00Z"),
      { gateway }
    );
    assert.equal(cancelled.refundCents, 70000);
    assert.equal(cancelled.retainedFeeCents, 20000);
    assert.equal(cancelled.payment?.status, "partially_refunded");
    assert.equal(cancelled.request.lifecycleStatus, "cancelled");
  });

  it("declines authorized booking and releases expired authorizations", async () => {
    const paymentRepo = getPaymentRepository();
    const portalRepo = getPortalRepository();
    const pastIso = "2026-11-01T12:00:00.000Z";

    // Booking 1: declined explicitly
    await portalRepo.addRequest({
      id: "req_b_decline",
      kind: "booking",
      residentId: "dr",
      paymentId: "pay_b_decline",
      title: "Resident lounge · Decline test",
      meta: "Requested",
      status: "Payment not completed",
      lifecycleStatus: "pending_payment",
      feeCents: 90000,
      spaceId: "resident-lounge",
      quote: LOUNGE_QUOTE,
      eventDateIso: "2026-12-15",
      createdAtIso: pastIso,
    });
    const p1 = await paymentRepo.create({
      id: "pay_b_decline",
      purpose: "space_booking",
      requestId: "req_b_decline",
      residentId: "dr",
      unitLabel: "Unit 14C",
      amountCents: 90000,
      currency: "usd",
      lineItems: priceBooking("resident-lounge", 3, catalog).lineItems,
      status: "pending_payment",
      refundedCents: 0,
      version: 1,
      createdAt: pastIso,
      updatedAt: pastIso,
      events: [],
    });
    const c1 = await gateway.createCheckout({
      payment: p1,
      customerEmail: "daniel.reyes@example.com",
      manualCapture: true,
      successPath: "/resident-portal/dashboard/amenities",
      cancelPath: "/resident-portal/dashboard/amenities",
      idempotencyKey: "checkout:pay_b_decline",
    });
    await paymentRepo.update(p1.id, p1.version, (cur) => ({
      ...cur,
      checkoutSessionId: c1.sessionId,
    }));
    await completeMockCheckoutSession(c1.sessionId, "pay");
    await syncCheckout(c1.sessionId, { gateway });

    const declined = await declineBooking("req_b_decline", "Date unavailable", "staff:test", {
      gateway,
    });
    assert.equal(declined.payment.status, "released");
    assert.equal(declined.request?.lifecycleStatus, "declined");
    assert.equal(declined.request?.status, "Declined — hold released");

    // Booking 2: expired hold released automatically
    await portalRepo.addRequest({
      id: "req_b_expire",
      kind: "booking",
      residentId: "dr",
      paymentId: "pay_b_expire",
      title: "Resident lounge · Expire test",
      meta: "Requested",
      status: "Payment not completed",
      lifecycleStatus: "pending_payment",
      feeCents: 90000,
      spaceId: "resident-lounge",
      quote: LOUNGE_QUOTE,
      eventDateIso: "2026-12-18",
      createdAtIso: pastIso,
    });
    const p2 = await paymentRepo.create({
      id: "pay_b_expire",
      purpose: "space_booking",
      requestId: "req_b_expire",
      residentId: "dr",
      unitLabel: "Unit 14C",
      amountCents: 90000,
      currency: "usd",
      lineItems: priceBooking("resident-lounge", 3, catalog).lineItems,
      status: "pending_payment",
      refundedCents: 0,
      version: 1,
      createdAt: pastIso,
      updatedAt: pastIso,
      events: [],
    });
    const c2 = await gateway.createCheckout({
      payment: p2,
      customerEmail: "daniel.reyes@example.com",
      manualCapture: true,
      successPath: "/resident-portal/dashboard/amenities",
      cancelPath: "/resident-portal/dashboard/amenities",
      idempotencyKey: "checkout:pay_b_expire",
    });
    await paymentRepo.update(p2.id, p2.version, (cur) => ({
      ...cur,
      checkoutSessionId: c2.sessionId,
    }));
    await completeMockCheckoutSession(c2.sessionId, "pay");
    await syncCheckout(c2.sessionId, { gateway, bookingApprovalDays: 5 });

    const released = await releaseExpiredAuthorizations({
      gateway,
      nowDate: new Date("2026-11-10T12:00:00.000Z"),
    });
    assert.equal(released.releasedCount, 1);
    const afterExpire = await paymentRepo.get("pay_b_expire");
    assert.equal(afterExpire?.status, "released");
  });
});
