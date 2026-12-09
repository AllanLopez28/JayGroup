import { sql } from "drizzle-orm";
import { bigint, boolean, date, index, integer, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { leases, residents } from "@/lib/db/schema/core";
import { app, renewalStage, signingMethod } from "@/lib/db/schema/enums";

const cents = (name: string) => bigint(name, { mode: "number" });

export const renewalOffers = app.table(
  "renewal_offers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** JG-REN-1042, or pending-<lease> before an offer exists. */
    ref: text("ref").notNull().unique(),
    /** Domain id used by the portal (RenewalOffer.id). */
    offerKey: text("offer_key").notNull(),
    leaseId: uuid("lease_id").notNull().references(() => leases.id, { onDelete: "cascade" }),
    residentId: uuid("resident_id").notNull().references(() => residents.id),
    hasOffer: boolean("has_offer").notNull().default(false),
    stage: renewalStage("stage").notNull(),
    currentRentCents: cents("current_rent_cents").notNull(),
    currentEndDate: date("current_end_date", { mode: "string" }).notNull(),
    respondBy: date("respond_by", { mode: "string" }),
    signBy: date("sign_by", { mode: "string" }),
    estOfferLabel: text("est_offer_label").notNull().default(""),
    managerName: text("manager_name").notNull(),
    managerInitials: text("manager_initials").notNull(),
    managerRole: text("manager_role").notNull(),
    managerPhone: text("manager_phone").notNull(),
    managerEmail: text("manager_email").notNull(),
    selectedTermMonths: integer("selected_term_months"),
    acceptedTermMonths: integer("accepted_term_months"),
    acceptedRentCents: cents("accepted_rent_cents"),
    method: signingMethod("method"),
    declineReason: text("decline_reason"),
    viewedAt: timestamp("viewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }),
    createdBy: text("created_by"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("renewal_offers_lease_idx").on(t.leaseId)]
);

export const renewalOfferOptions = app.table(
  "renewal_offer_options",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    offerId: uuid("offer_id").notNull().references(() => renewalOffers.id, { onDelete: "cascade" }),
    termMonths: integer("term_months").notNull(),
    monthlyRentCents: cents("monthly_rent_cents").notNull(),
    startDate: date("start_date", { mode: "string" }).notNull(),
    endDate: date("end_date", { mode: "string" }).notNull(),
    startLabel: text("start_label").notNull(),
    endLabel: text("end_label").notNull(),
    fixedUntilLabel: text("fixed_until_label").notNull(),
  },
  (t) => [uniqueIndex("renewal_offer_options_key").on(t.offerId, t.termMonths)]
);

/** One signing track per method choice; only one is current per offer. */
export const renewalSignings = app.table(
  "renewal_signings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    offerId: uuid("offer_id").notNull().references(() => renewalOffers.id, { onDelete: "cascade" }),
    method: signingMethod("method"),
    isCurrent: boolean("is_current").notNull().default(true),
    changeReasons: text("change_reasons").array().notNull().default(sql`'{}'::text[]`),
    changeComment: text("change_comment"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("renewal_signings_one_current").on(t.offerId).where(sql`${t.isCurrent}`)]
);

export const renewalSigners = app.table(
  "renewal_signers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    signingId: uuid("signing_id").notNull().references(() => renewalSignings.id, { onDelete: "cascade" }),
    residentId: uuid("resident_id").notNull().references(() => residents.id),
    name: text("name").notNull(),
    initials: text("initials").notNull(),
    email: text("email").notNull().default(""),
    signed: boolean("signed").notNull().default(false),
    reminderSent: boolean("reminder_sent").notNull().default(false),
    position: integer("position").notNull().default(0),
  },
  (t) => [uniqueIndex("renewal_signers_key").on(t.signingId, t.residentId)]
);

export const renewalVisits = app.table("renewal_visits", {
  id: uuid("id").primaryKey().defaultRandom(),
  signingId: uuid("signing_id")
    .notNull()
    .unique()
    .references(() => renewalSignings.id, { onDelete: "cascade" }),
  visitDate: date("visit_date", { mode: "string" }).notNull(),
  windowStart: text("window_start").notNull(),
  windowLabel: text("window_label").notNull(),
  phone: text("phone").notNull().default(""),
  language: text("language").notNull().default("English"),
  /** Resident refs attending (small list, only displayed). */
  attendeeRefs: text("attendee_refs").array().notNull().default(sql`'{}'::text[]`),
  notes: text("notes").notNull().default(""),
});

export const renewalUploads = app.table(
  "renewal_uploads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    signingId: uuid("signing_id").notNull().references(() => renewalSignings.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull(),
  },
  (t) => [uniqueIndex("renewal_uploads_key").on(t.signingId, t.version)]
);

export const renewalUploadFiles = app.table("renewal_upload_files", {
  /** Same id the domain uses (UploadedFileMeta.id). */
  id: text("id").primaryKey(),
  uploadId: uuid("upload_id").notNull().references(() => renewalUploads.id, { onDelete: "cascade" }),
  position: integer("position").notNull().default(0),
  /** Original file name: metadata only. */
  name: text("name").notNull(),
  mime: text("mime").notNull(),
  bytes: integer("bytes").notNull(),
  storageKey: text("storage_key"),
});

export const renewalQuestions = app.table(
  "renewal_questions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ref: text("ref").notNull(),
    offerId: uuid("offer_id").notNull().references(() => renewalOffers.id, { onDelete: "cascade" }),
    fromName: text("from_name").notNull(),
    askedAt: timestamp("asked_at", { withTimezone: true }).notNull(),
    body: text("body").notNull(),
    replyAt: timestamp("reply_at", { withTimezone: true }),
    replyBy: text("reply_by"),
    replyBody: text("reply_body"),
  },
  (t) => [uniqueIndex("renewal_questions_ref_key").on(t.offerId, t.ref)]
);
