import { sql } from "drizzle-orm";
import { bigint, boolean, check, date, index, integer, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { leases } from "@/lib/db/schema/core";
import { app, rentMethod } from "@/lib/db/schema/enums";

const cents = (name: string) => bigint(name, { mode: "number" });

/** Demo mirror of the rent ledger (ManageGo stays the authority in production). */
export const rentCharges = app.table(
  "rent_charges",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ref: text("ref").notNull().unique(),
    leaseId: uuid("lease_id").notNull().references(() => leases.id, { onDelete: "cascade" }),
    /** "YYYY-MM" */
    period: text("period").notNull(),
    rentCents: cents("rent_cents").notNull(),
    lateFeeCents: cents("late_fee_cents").notNull().default(0),
    lateFeeWaived: boolean("late_fee_waived").notNull().default(false),
    waivedReason: text("waived_reason"),
  },
  (t) => [
    uniqueIndex("rent_charges_lease_period_key").on(t.leaseId, t.period),
    check("rent_charges_period_chk", sql`${t.period} ~ '^[0-9]{4}-[0-9]{2}$'`),
    check("rent_charges_amounts_chk", sql`${t.rentCents} >= 0 and ${t.lateFeeCents} >= 0`),
    // Removing a late fee always needs a reason.
    check(
      "rent_charges_waive_reason_chk",
      sql`not ${t.lateFeeWaived} or (${t.waivedReason} is not null and length(btrim(${t.waivedReason})) > 0)`
    ),
  ]
);

export const rentPayments = app.table(
  "rent_payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ref: text("ref").notNull().unique(),
    chargeId: uuid("charge_id").notNull().references(() => rentCharges.id, { onDelete: "cascade" }),
    amountCents: cents("amount_cents").notNull(),
    paidOn: date("paid_on", { mode: "string" }).notNull(),
    method: rentMethod("method").notNull(),
    position: integer("position").notNull().default(0),
  },
  (t) => [index("rent_payments_charge_idx").on(t.chargeId), check("rent_payments_amount_chk", sql`${t.amountCents} > 0`)]
);
