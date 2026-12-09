import { sql } from "drizzle-orm";
import { bigint, boolean, check, date, index, integer, jsonb, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { buildings, residents } from "@/lib/db/schema/core";
import { agreementStatus, app, bookingStatus } from "@/lib/db/schema/enums";

const cents = (name: string) => bigint(name, { mode: "number" });

export interface SpaceRule {
  icon: string;
  title: string;
  description: string;
}

export const spaces = app.table("spaces", {
  id: uuid("id").primaryKey().defaultRandom(),
  ref: text("ref").notNull().unique(),
  buildingId: uuid("building_id").notNull().references(() => buildings.id, { onDelete: "cascade" }),
  category: text("category").notNull(),
  name: text("name").notNull(),
  icon: text("icon").notNull().default("lounge"),
  hoursLabel: text("hours_label").notNull().default(""),
  openHour: integer("open_hour").notNull(),
  closeHour: integer("close_hour").notNull(),
  active: boolean("active").notNull().default(true),
  position: integer("position").notNull().default(0),
  /** Display-only house rules (jsonb: nobody filters on them). Placeholders like {lateFee} are filled from pricing. */
  rules: jsonb("rules").$type<SpaceRule[]>().notNull().default(sql`'[]'::jsonb`),
});

export const spacePriceVersions = app.table(
  "space_price_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    spaceId: uuid("space_id").notNull().references(() => spaces.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    effectiveOn: date("effective_on", { mode: "string" }).notNull(),
    hourlyRateCents: cents("hourly_rate_cents").notNull(),
    minHours: integer("min_hours").notNull(),
    cleaningFeeCents: cents("cleaning_fee_cents").notNull(),
    maxGuests: integer("max_guests").notNull(),
    overtimeMinutes: integer("overtime_minutes").notNull(),
    overtimeCents: cents("overtime_cents").notNull(),
    lateCancellationFeeCents: cents("late_cancellation_fee_cents").notNull(),
    freeCancellationDays: integer("free_cancellation_days").notNull(),
  },
  (t) => [uniqueIndex("space_price_versions_key").on(t.spaceId, t.version)]
);

export const spaceAgreements = app.table(
  "space_agreements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    spaceId: uuid("space_id").notNull().references(() => spaces.id, { onDelete: "cascade" }),
    version: text("version").notNull(),
    status: agreementStatus("status").notNull(),
    createdOn: date("created_on", { mode: "string" }).notNull(),
    fileName: text("file_name"),
    storageKey: text("storage_key"),
    mime: text("mime"),
    bytes: integer("bytes"),
  },
  (t) => [uniqueIndex("space_agreements_key").on(t.spaceId, t.version)]
);

export const spaceBlockedDates = app.table(
  "space_blocked_dates",
  {
    spaceId: uuid("space_id").notNull().references(() => spaces.id, { onDelete: "cascade" }),
    blockedOn: date("blocked_on", { mode: "string" }).notNull(),
    reason: text("reason").notNull(),
  },
  (t) => [primaryKey({ columns: [t.spaceId, t.blockedOn] })]
);

export const bookings = app.table(
  "bookings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ref: text("ref").notNull().unique(),
    residentId: uuid("resident_id").notNull().references(() => residents.id),
    buildingId: uuid("building_id").notNull().references(() => buildings.id),
    spaceId: uuid("space_id").notNull().references(() => spaces.id),
    eventDate: date("event_date", { mode: "string" }).notNull(),
    startHour: integer("start_hour").notNull(),
    durationHours: integer("duration_hours").notNull(),
    guests: text("guests").notNull(),
    status: bookingStatus("status").notNull(),
    // Quote copied when the booking is created (later price changes never touch it).
    priceVersionId: uuid("price_version_id").references(() => spacePriceVersions.id),
    pricingVersion: integer("pricing_version"),
    hourlyRateCents: cents("hourly_rate_cents"),
    quotedHours: integer("quoted_hours"),
    rentalCents: cents("rental_cents"),
    cleaningCents: cents("cleaning_cents"),
    totalCents: cents("total_cents"),
    lateCancellationFeeCents: cents("late_cancellation_fee_cents"),
    freeCancellationDays: integer("free_cancellation_days"),
    // Agreement accepted with the request.
    agreementId: uuid("agreement_id").references(() => spaceAgreements.id),
    agreementVersion: text("agreement_version"),
    agreementAcceptedAt: timestamp("agreement_accepted_at", { withTimezone: true }),
    approvalDeadline: timestamp("approval_deadline", { withTimezone: true }),
    declineReason: text("decline_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (t) => [
    index("bookings_space_date_idx").on(t.spaceId, t.eventDate),
    index("bookings_resident_idx").on(t.residentId),
    check("bookings_hours_chk", sql`${t.startHour} between 0 and 24 and ${t.durationHours} between 1 and 24`),
    check("bookings_quote_chk", sql`(${t.totalCents} is null) = (${t.pricingVersion} is null)`),
    check("bookings_agreement_chk", sql`(${t.agreementVersion} is null) = (${t.agreementAcceptedAt} is null)`),
  ]
);

export const bookingChecklistItems = app.table(
  "booking_checklist_items",
  {
    bookingId: uuid("booking_id").notNull().references(() => bookings.id, { onDelete: "cascade" }),
    item: text("item").notNull(),
    done: boolean("done").notNull(),
  },
  (t) => [primaryKey({ columns: [t.bookingId, t.item] })]
);

export const bookingNotes = app.table(
  "booking_notes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bookingId: uuid("booking_id").notNull().references(() => bookings.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("booking_notes_position_key").on(t.bookingId, t.position)]
);
