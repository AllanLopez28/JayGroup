import { sql } from "drizzle-orm";
import { bigint, boolean, check, index, integer, jsonb, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { buildings, residents } from "@/lib/db/schema/core";
import { app, paymentPurpose, paymentStatus } from "@/lib/db/schema/enums";
import { keyRequests } from "@/lib/db/schema/keys";
import { bookings } from "@/lib/db/schema/spaces";

const cents = (name: string) => bigint(name, { mode: "number" });

export interface PaymentLineItemJson {
  label: string;
  unitAmountCents: number;
  quantity: number;
}

export const payments = app.table(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** PAY-7790 */
    ref: text("ref").notNull().unique(),
    purpose: paymentPurpose("purpose").notNull(),
    keyRequestId: uuid("key_request_id").references(() => keyRequests.id),
    bookingId: uuid("booking_id").references(() => bookings.id),
    residentId: uuid("resident_id").notNull().references(() => residents.id),
    buildingId: uuid("building_id").notNull().references(() => buildings.id),
    unitLabel: text("unit_label").notNull(),
    currency: text("currency").notNull().default("usd"),
    amountCents: cents("amount_cents").notNull(),
    refundedCents: cents("refunded_cents").notNull().default(0),
    status: paymentStatus("status").notNull(),
    /** Receipt lines shown in Checkout (jsonb: display only, nobody filters on them). */
    lineItems: jsonb("line_items").$type<PaymentLineItemJson[]>().notNull().default(sql`'[]'::jsonb`),
    checkoutSessionId: text("checkout_session_id"),
    checkoutUrl: text("checkout_url"),
    checkoutExpiresAt: timestamp("checkout_expires_at", { withTimezone: true }),
    paymentIntentId: text("payment_intent_id"),
    captureBefore: timestamp("capture_before", { withTimezone: true }),
    approvalDeadline: timestamp("approval_deadline", { withTimezone: true }),
    cardBrand: text("card_brand"),
    cardLast4: text("card_last4"),
    disputeId: text("dispute_id"),
    needsReview: boolean("needs_review").notNull().default(false),
    /** Optimistic concurrency: UPDATE … WHERE version = $expected. */
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (t) => [
    uniqueIndex("payments_checkout_session_key").on(t.checkoutSessionId),
    uniqueIndex("payments_payment_intent_key").on(t.paymentIntentId),
    index("payments_resident_idx").on(t.residentId),
    index("payments_status_idx").on(t.status),
    check(
      "payments_one_origin_chk",
      sql`(${t.purpose} = 'extra_key' and ${t.keyRequestId} is not null and ${t.bookingId} is null)
       or (${t.purpose} = 'space_booking' and ${t.bookingId} is not null and ${t.keyRequestId} is null)`
    ),
    check("payments_amount_chk", sql`${t.amountCents} >= 0`),
    check("payments_refund_chk", sql`${t.refundedCents} >= 0 and ${t.refundedCents} <= ${t.amountCents}`),
  ]
);

/** Timeline of a payment (append only). */
export const paymentEvents = app.table(
  "payment_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    paymentId: uuid("payment_id").notNull().references(() => payments.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    type: text("type").notNull(),
    label: text("label").notNull(),
    ref: text("ref"),
    stripeEventId: text("stripe_event_id"),
    /** Raw event details (jsonb: kept for support, never queried). */
    data: jsonb("data").$type<Record<string, unknown>>(),
  },
  (t) => [uniqueIndex("payment_events_position_key").on(t.paymentId, t.position)]
);

export const paymentRefunds = app.table(
  "payment_refunds",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    paymentId: uuid("payment_id").notNull().references(() => payments.id, { onDelete: "cascade" }),
    amountCents: cents("amount_cents").notNull(),
    reason: text("reason").notNull(),
    actor: text("actor").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("payment_refunds_payment_idx").on(t.paymentId),
    check("payment_refunds_amount_chk", sql`${t.amountCents} > 0`),
    // A refund always needs a reason.
    check("payment_refunds_reason_chk", sql`length(btrim(${t.reason})) > 0`),
  ]
);

/** Webhook idempotency: one row per Stripe event.id, inserted before processing. */
export const stripeEvents = app.table("stripe_events", {
  id: text("id").primaryKey(),
  type: text("type").notNull(),
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
});

/** State of the mock Checkout gateway (PAYMENTS_MODE=mock), so it survives serverless instances. */
export const mockCheckoutSessions = app.table("mock_checkout_sessions", {
  sessionId: text("session_id").primaryKey(),
  paymentIntentId: text("payment_intent_id").notNull().unique(),
  /** Whole simulated session (jsonb: internal mock state, never queried by field). */
  state: jsonb("state").$type<Record<string, unknown>>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
