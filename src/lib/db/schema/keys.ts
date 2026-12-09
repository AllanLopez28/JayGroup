import { sql } from "drizzle-orm";
import { bigint, check, index, integer, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { buildings, residents } from "@/lib/db/schema/core";
import { app, keyRequestStatus, keyType } from "@/lib/db/schema/enums";

const cents = (name: string) => bigint(name, { mode: "number" });

export const keyRequests = app.table(
  "key_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ref: text("ref").notNull().unique(),
    residentId: uuid("resident_id").notNull().references(() => residents.id),
    buildingId: uuid("building_id").notNull().references(() => buildings.id),
    keyType: keyType("key_type").notNull(),
    quantity: integer("quantity").notNull(),
    unitPriceCents: cents("unit_price_cents").notNull(),
    totalCents: cents("total_cents").notNull(),
    status: keyRequestStatus("status").notNull(),
    reason: text("reason"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    pickedUpBy: text("picked_up_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (t) => [
    index("key_requests_resident_idx").on(t.residentId),
    check("key_requests_qty_chk", sql`${t.quantity} between 1 and 10`),
    check("key_requests_total_chk", sql`${t.totalCents} = ${t.unitPriceCents} * ${t.quantity}`),
  ]
);

export const keyRequestNotes = app.table(
  "key_request_notes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    keyRequestId: uuid("key_request_id").notNull().references(() => keyRequests.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("key_request_notes_position_key").on(t.keyRequestId, t.position)]
);
