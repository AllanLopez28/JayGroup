import "server-only";

// PaymentRepository on the database. Updates are optimistic (UPDATE … WHERE version = $n),
// the event timeline is append-only and Stripe event ids are claimed before processing.

import { and, asc, desc, eq, inArray, or } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { uid } from "@/lib/db/ids";
import * as t from "@/lib/db/schema";
import { withWriteLock } from "@/lib/db/tx";
import { OptimisticConcurrencyError, type PaymentRepository } from "@/lib/payments/repository";
import type { PaymentEvent, PaymentRecord } from "@/lib/payments/types";

type Row = typeof t.payments.$inferSelect;
type EventRow = typeof t.paymentEvents.$inferSelect;

/** Short label for the staff timeline. */
const EVENT_LABEL: Record<string, string> = {
  "payment.created": "Checkout created",
  "checkout.session_created": "Checkout session opened",
  "checkout.session_retried": "Checkout session reopened",
  "checkout.session.completed": "checkout.session.completed",
  "payment_intent.payment_failed": "Payment failed",
  "payment_intent.canceled": "Hold released",
  "charge.refunded": "Refund issued",
  "charge.dispute.created": "charge.dispute.created",
};

function eventLabel(e: PaymentEvent): string {
  return EVENT_LABEL[e.type] ?? e.type;
}

const iso = (d: Date | null) => (d ? d.toISOString() : undefined);

async function lookups(rows: Row[]) {
  const db = getDb();
  const keyIds = rows.map((r) => r.keyRequestId).filter((x): x is string => !!x);
  const bookingIds = rows.map((r) => r.bookingId).filter((x): x is string => !!x);
  const [keys, bookings, residents, events] = await Promise.all([
    keyIds.length ? db.select({ id: t.keyRequests.id, ref: t.keyRequests.ref }).from(t.keyRequests).where(inArray(t.keyRequests.id, keyIds)) : [],
    bookingIds.length ? db.select({ id: t.bookings.id, ref: t.bookings.ref }).from(t.bookings).where(inArray(t.bookings.id, bookingIds)) : [],
    rows.length ? db.select({ id: t.residents.id, ref: t.residents.ref }).from(t.residents).where(inArray(t.residents.id, [...new Set(rows.map((r) => r.residentId))])) : [],
    rows.length
      ? db.select().from(t.paymentEvents).where(inArray(t.paymentEvents.paymentId, rows.map((r) => r.id))).orderBy(asc(t.paymentEvents.position))
      : ([] as EventRow[]),
  ]);
  return {
    request: new Map([...keys, ...bookings].map((x) => [x.id, x.ref])),
    resident: new Map(residents.map((x) => [x.id, x.ref])),
    events: events,
  };
}

function toRecord(p: Row, l: Awaited<ReturnType<typeof lookups>>): PaymentRecord {
  return {
    id: p.ref,
    purpose: p.purpose,
    requestId: l.request.get((p.keyRequestId ?? p.bookingId)!) ?? "",
    residentId: l.resident.get(p.residentId) ?? "",
    unitLabel: p.unitLabel,
    amountCents: p.amountCents,
    currency: "usd",
    lineItems: p.lineItems.map((li) => ({ ...li })),
    status: p.status,
    ...(p.checkoutSessionId ? { checkoutSessionId: p.checkoutSessionId } : {}),
    ...(p.checkoutUrl ? { checkoutUrl: p.checkoutUrl } : {}),
    ...(p.checkoutExpiresAt ? { checkoutExpiresAt: iso(p.checkoutExpiresAt) } : {}),
    ...(p.paymentIntentId ? { paymentIntentId: p.paymentIntentId } : {}),
    ...(p.captureBefore ? { captureBefore: iso(p.captureBefore) } : {}),
    ...(p.approvalDeadline ? { approvalDeadline: iso(p.approvalDeadline) } : {}),
    ...(p.cardBrand ? { cardBrand: p.cardBrand } : {}),
    ...(p.cardLast4 ? { cardLast4: p.cardLast4 } : {}),
    ...(p.disputeId ? { disputeId: p.disputeId } : {}),
    needsReview: p.needsReview,
    refundedCents: p.refundedCents,
    version: p.version,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
    events: l.events
      .filter((e) => e.paymentId === p.id)
      .map((e) => ({
        at: e.occurredAt.toISOString(),
        type: e.type === "admin" ? e.label : e.type,
        ...(e.stripeEventId ? { stripeEventId: e.stripeEventId } : {}),
        ...(e.data ? { data: e.data } : {}),
      })),
  };
}

async function many(rows: Row[]): Promise<PaymentRecord[]> {
  if (!rows.length) return [];
  const l = await lookups(rows);
  return rows.map((r) => toRecord(r, l));
}

async function one(rows: Row[]): Promise<PaymentRecord | null> {
  return (await many(rows.slice(0, 1)))[0] ?? null;
}

function columns(r: PaymentRecord) {
  return {
    status: r.status,
    amountCents: r.amountCents,
    refundedCents: r.refundedCents,
    lineItems: r.lineItems.map((li) => ({ ...li })),
    checkoutSessionId: r.checkoutSessionId ?? null,
    checkoutUrl: r.checkoutUrl ?? null,
    checkoutExpiresAt: r.checkoutExpiresAt ? new Date(r.checkoutExpiresAt) : null,
    paymentIntentId: r.paymentIntentId ?? null,
    captureBefore: r.captureBefore ? new Date(r.captureBefore) : null,
    approvalDeadline: r.approvalDeadline ? new Date(r.approvalDeadline) : null,
    cardBrand: r.cardBrand ?? null,
    cardLast4: r.cardLast4 ?? null,
    disputeId: r.disputeId ?? null,
    needsReview: !!r.needsReview,
  };
}

function eventRows(paymentId: string, events: PaymentEvent[], from: number) {
  return events.slice(from).map((e, i) => ({
    paymentId,
    position: from + i,
    occurredAt: new Date(e.at),
    type: e.type,
    label: eventLabel(e),
    stripeEventId: e.stripeEventId ?? null,
    data: e.data ?? null,
  }));
}

export const dbPaymentRepository: PaymentRepository = {
  async create(record) {
    const db = getDb();
    const isKey = record.purpose === "extra_key";
    const owner = isKey ? uid("key_request", record.requestId) : uid("booking", record.requestId);
    const [req] = isKey
      ? await db.select({ buildingId: t.keyRequests.buildingId }).from(t.keyRequests).where(eq(t.keyRequests.id, owner))
      : await db.select({ buildingId: t.bookings.buildingId }).from(t.bookings).where(eq(t.bookings.id, owner));
    if (!req) throw new Error("Payment request not found");
    const id = uid("payment", record.id);
    await db.transaction(async (tx) => {
      await tx.insert(t.payments).values({
        id,
        ref: record.id,
        purpose: record.purpose,
        keyRequestId: isKey ? owner : null,
        bookingId: isKey ? null : owner,
        residentId: uid("resident", record.residentId),
        buildingId: req.buildingId,
        unitLabel: record.unitLabel,
        currency: record.currency,
        ...columns(record),
        version: 1,
        createdAt: new Date(record.createdAt),
        updatedAt: new Date(record.updatedAt),
      });
      const evs = eventRows(id, record.events, 0);
      if (evs.length) await tx.insert(t.paymentEvents).values(evs);
    });
    return (await this.get(record.id))!;
  },

  async get(id) {
    return one(await getDb().select().from(t.payments).where(eq(t.payments.ref, id)));
  },

  async getBySession(sessionId) {
    return one(await getDb().select().from(t.payments).where(eq(t.payments.checkoutSessionId, sessionId)));
  },

  async getByIntent(paymentIntentId) {
    return one(await getDb().select().from(t.payments).where(eq(t.payments.paymentIntentId, paymentIntentId)));
  },

  async getByRequestId(requestId) {
    const owner = requestId.startsWith("KR-") ? eq(t.payments.keyRequestId, uid("key_request", requestId)) : eq(t.payments.bookingId, uid("booking", requestId));
    return one(await getDb().select().from(t.payments).where(owner).orderBy(desc(t.payments.createdAt)).limit(1));
  },

  async update(id, expectedVersion, updater) {
    const current = await this.get(id);
    if (!current) throw new Error(`Payment not found: ${id}`);
    if (current.version !== expectedVersion) throw new OptimisticConcurrencyError(id, expectedVersion, current.version);
    const next = updater({ ...current, lineItems: current.lineItems.map((li) => ({ ...li })), events: [...current.events] });
    if (next.events.length < current.events.length) throw new Error(`Payment ${id}: events are append-only`);
    const pid = uid("payment", id);
    await withWriteLock(async (tx) => {
      const res = await tx
        .update(t.payments)
        .set({ ...columns(next), version: expectedVersion + 1, updatedAt: new Date() })
        .where(and(eq(t.payments.id, pid), eq(t.payments.version, expectedVersion)))
        .returning({ version: t.payments.version });
      if (res.length !== 1) throw new OptimisticConcurrencyError(id, expectedVersion, -1);
      const evs = eventRows(pid, next.events, current.events.length);
      if (evs.length) await tx.insert(t.paymentEvents).values(evs);
      const refunded = next.refundedCents - current.refundedCents;
      if (refunded > 0) {
        const last = next.events.at(-1);
        const reason = typeof last?.data?.reason === "string" && last.data.reason.trim() ? last.data.reason : (last?.type ?? "Refund");
        const actor = typeof last?.data?.actor === "string" ? last.data.actor : "system";
        await tx.insert(t.paymentRefunds).values({ paymentId: pid, amountCents: refunded, reason, actor });
      }
    });
    return (await this.get(id))!;
  },

  async listForResident(residentId) {
    return many(await getDb().select().from(t.payments).where(eq(t.payments.residentId, uid("resident", residentId))).orderBy(desc(t.payments.createdAt)));
  },

  async listAll() {
    return many(await getDb().select().from(t.payments).orderBy(desc(t.payments.createdAt)));
  },

  async hasProcessedEvent(eventId) {
    const rows = await getDb().select({ id: t.stripeEvents.id }).from(t.stripeEvents).where(eq(t.stripeEvents.id, eventId));
    return rows.length > 0;
  },

  async markEventProcessed(eventId) {
    await getDb().insert(t.stripeEvents).values({ id: eventId, type: "processed" }).onConflictDoNothing();
  },

  async claimEvent(eventId, type) {
    const rows = await getDb().insert(t.stripeEvents).values({ id: eventId, type }).onConflictDoNothing().returning({ id: t.stripeEvents.id });
    return rows.length === 1;
  },

  async releaseEvent(eventId) {
    await getDb().delete(t.stripeEvents).where(eq(t.stripeEvents.id, eventId));
  },

  async reset() {
    throw new Error("Use Reset demo (db:reset) to restore the database.");
  },
};

/** Payments of a set of requests (for views that join requests and payments). */
export async function paymentsForRequests(refs: string[]): Promise<PaymentRecord[]> {
  const keys = refs.filter((r) => r.startsWith("KR-")).map((r) => uid("key_request", r));
  const bookings = refs.filter((r) => !r.startsWith("KR-")).map((r) => uid("booking", r));
  const conds = [];
  if (keys.length) conds.push(inArray(t.payments.keyRequestId, keys));
  if (bookings.length) conds.push(inArray(t.payments.bookingId, bookings));
  if (!conds.length) return [];
  return many(await getDb().select().from(t.payments).where(conds.length === 1 ? conds[0] : or(...conds)));
}
