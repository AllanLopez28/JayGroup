// Portal and payment repositories on a real Postgres engine (PGlite): requests written by
// the portal are the same rows the staff panel reads.

import { test } from "node:test";
import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import { setDbOverride } from "@/lib/db/client";
import * as t from "@/lib/db/schema";
import { readWorld } from "@/lib/db/mappers/world";
import { seedDatabase } from "@/lib/db/seed";
import { dbPaymentRepository } from "@/lib/payments/db-repository";
import { MockGateway, completeMockCheckoutSession } from "@/lib/payments/mock-gateway";
import { pricingCatalogFromState, priceBooking } from "@/lib/payments/pricing";
import { OptimisticConcurrencyError } from "@/lib/payments/repository";
import { dbPortalRepository } from "@/lib/portal/db-repository";
import { allocateRef } from "@/lib/portal/refs";
import { dbRenewalRepository, outboxNotificationService } from "@/lib/renewals/db";
import { createMemoryStore, setObjectStore } from "@/lib/storage";
import { createTestDb } from "./helpers/pglite.ts";

test("portal requests, payments, webhooks claims and mock sessions live in the database", async () => {
  process.env.DATA_MODE = "db";
  const { db, close } = await createTestDb();
  const store = createMemoryStore();
  setObjectStore(store);
  setDbOverride(db);
  try {
    await seedDatabase(db, store);
    const { state } = await readWorld(db);
    const catalog = pricingCatalogFromState(state, "the-fleet");

    // Booking with the quote copied in, then its payment.
    const bookingRef = await allocateRef("BK");
    const payRef = await allocateRef("PAY");
    assert.match(bookingRef, /^BK-1\d{4}$/);
    assert.notEqual(bookingRef.slice(3), payRef.slice(4));
    const pricing = priceBooking("resident-lounge", 3, catalog, { dateIso: "2026-12-28", startHour: 18 });
    const now = new Date().toISOString();
    await dbPortalRepository.addRequest({
      id: bookingRef,
      kind: "booking",
      residentId: "dr",
      buildingId: "the-fleet",
      paymentId: payRef,
      title: "",
      meta: "",
      status: "",
      lifecycleStatus: "pending_payment",
      feeCents: pricing.totalCents,
      spaceId: "resident-lounge",
      eventDateIso: "2026-12-28",
      startHour: 18,
      durationHours: 3,
      guests: "1–10 guests",
      createdAtIso: now,
      agreementVersion: "2026-01",
      agreementAcceptedAtIso: now,
      quote: {
        pricingVersion: catalog.spaces.find((s) => s.id === "resident-lounge")!.pricing!.version ?? 1,
        hourlyRateCents: 25000,
        hours: 3,
        rentalCents: pricing.rentalCents,
        cleaningCents: pricing.cleaningCents,
        totalCents: pricing.totalCents,
        lateCancellationFeeCents: 20000,
        freeCancellationDays: 10,
      },
      audit: [{ at: now, type: "booking.created_pending_hold", actor: "resident:dr" }],
    });
    const payment = await dbPaymentRepository.create({
      id: payRef,
      purpose: "space_booking",
      requestId: bookingRef,
      residentId: "dr",
      unitLabel: "Unit 14C",
      amountCents: pricing.totalCents,
      currency: "usd",
      lineItems: pricing.lineItems,
      status: "pending_payment",
      refundedCents: 0,
      version: 1,
      createdAt: now,
      updatedAt: now,
      events: [{ at: now, type: "payment.created" }],
    });

    const req = await dbPortalRepository.getRequest(bookingRef);
    assert.equal(req?.residentId, "dr");
    assert.equal(req?.quote?.freeCancellationDays, 10);
    assert.equal(req?.paymentId, payRef);
    assert.match(req!.title, /Resident lounge/i);

    // The staff panel sees the same booking.
    const after = await readWorld(db);
    assert.ok(after.state.bookings.some((b) => b.id === bookingRef));

    // Optimistic versioning and append-only events.
    const v2 = await dbPaymentRepository.update(payRef, payment.version, (cur) => ({
      ...cur,
      status: "authorized",
      events: [...cur.events, { at: now, type: "checkout.session.completed" }],
    }));
    assert.equal(v2.version, 2);
    assert.equal(v2.events.length, 2);
    await assert.rejects(dbPaymentRepository.update(payRef, 1, (cur) => cur), OptimisticConcurrencyError);

    // Stripe event ids are claimed once.
    assert.equal(await dbPaymentRepository.claimEvent("evt_1", "checkout.session.completed"), true);
    assert.equal(await dbPaymentRepository.claimEvent("evt_1", "checkout.session.completed"), false);

    // Mock gateway sessions are persisted.
    const gw = new MockGateway();
    const created = await gw.createCheckout({
      payment: v2,
      manualCapture: true,
      successPath: "/a",
      cancelPath: "/b",
      idempotencyKey: "k",
    });
    const rows = await db.select().from(t.mockCheckoutSessions).where(eq(t.mockCheckoutSessions.sessionId, created.sessionId));
    assert.equal(rows.length, 1);
    await completeMockCheckoutSession(created.sessionId, "pay");
    assert.equal((await gw.retrieveCheckout(created.sessionId)).paymentIntentStatus, "requires_capture");

    // Notifications land in the Outbox as not_sent.
    await outboxNotificationService.send("team@example.com", "Hello", "Body");
    const outbox = await db.select().from(t.outbox).where(eq(t.outbox.subject, "Hello"));
    assert.equal(outbox[0]?.status, "not_sent");

    // Renewal offer read from the database; a lease without a renewal gets a "not due" offer.
    const offer = await dbRenewalRepository.getOffer(state.residents.find((r) => r.id === "dr")!.leaseId);
    assert.ok(offer.ref.startsWith("JG-REN-"));
    const liam = state.residents.find((r) => r.id === "lw")!;
    const none = await dbRenewalRepository.getOffer(liam.leaseId);
    assert.equal(none.leaseId, liam.leaseId);

    // A database created before the guide can accept the first guest booking without reseeding.
    await db.delete(t.spaces).where(eq(t.spaces.ref, "sauna"));
    const legacy = pricingCatalogFromState((await readWorld(db)).state, "the-fleet");
    const passes = priceBooking("sauna", 1, legacy, { guestCount: 2 });
    const guestRef = await allocateRef("BK");
    await dbPortalRepository.addRequest({
      id: guestRef,
      kind: "booking",
      residentId: "dr",
      buildingId: "the-fleet",
      title: "",
      meta: "",
      status: "",
      lifecycleStatus: "pending_payment",
      feeCents: passes.totalCents,
      spaceId: "sauna",
      eventDateIso: "2026-12-11",
      startHour: 18,
      durationHours: 1,
      guests: "2 guests",
      createdAtIso: now,
      quote: {
        pricingVersion: 1,
        hourlyRateCents: 0,
        hours: 1,
        rentalCents: passes.rentalCents,
        cleaningCents: 0,
        totalCents: passes.totalCents,
        freeCancellationDays: 0,
        lateCancellationFeeCents: 0,
      },
    });
    const guestBooking = await dbPortalRepository.getRequest(guestRef);
    assert.equal(guestBooking?.feeCents, 7000);
    assert.equal(guestBooking?.guests, "2 guests");
    assert.equal(guestBooking?.quote?.lateCancellationFeeCents, 0);
    assert.ok((await readWorld(db)).state.bookings.some((b) => b.id === guestRef));
  } finally {
    setDbOverride(null);
    setObjectStore(null);
    process.env.DATA_MODE = "memory";
    await close();
  }
});
