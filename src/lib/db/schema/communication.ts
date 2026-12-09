import { sql } from "drizzle-orm";
import { boolean, check, date, index, integer, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { buildings, residents } from "@/lib/db/schema/core";
import { announcementIcon, announcementStatus, app, feedbackStatus } from "@/lib/db/schema/enums";

export const announcements = app.table(
  "announcements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ref: text("ref").notNull().unique(),
    category: text("category").notNull(),
    icon: announcementIcon("icon").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull(),
    dateLabel: text("date_label").notNull(),
    featured: boolean("featured").notNull().default(false),
    featuredAmount: text("featured_amount").notNull().default(""),
    status: announcementStatus("status").notNull(),
    publishOn: date("publish_on", { mode: "string" }).notNull(),
    expireOn: date("expire_on", { mode: "string" }),
    sendEmail: boolean("send_email").notNull().default(false),
    readPct: integer("read_pct").notNull().default(0),
    /** true = every building; otherwise see announcement_audiences. */
    allBuildings: boolean("all_buildings").notNull().default(true),
    floorMin: integer("floor_min"),
    floorMax: integer("floor_max"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // Only one featured announcement may be published at a time.
    uniqueIndex("announcements_one_featured").on(sql`(true)`).where(sql`${t.featured} and ${t.status} = 'published'`),
    check("announcements_title_chk", sql`length(${t.title}) <= 80 and length(${t.description}) <= 280`),
    check("announcements_floors_chk", sql`(${t.floorMin} is null) = (${t.floorMax} is null) and (${t.floorMin} is null or ${t.floorMin} <= ${t.floorMax})`),
  ]
);

export const announcementAudiences = app.table(
  "announcement_audiences",
  {
    announcementId: uuid("announcement_id").notNull().references(() => announcements.id, { onDelete: "cascade" }),
    buildingId: uuid("building_id").notNull().references(() => buildings.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.announcementId, t.buildingId] })]
);

export const announcementReads = app.table(
  "announcement_reads",
  {
    announcementId: uuid("announcement_id").notNull().references(() => announcements.id, { onDelete: "cascade" }),
    residentId: uuid("resident_id").notNull().references(() => residents.id, { onDelete: "cascade" }),
    readAt: timestamp("read_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.announcementId, t.residentId] })]
);

export const feedback = app.table(
  "feedback",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ref: text("ref").notNull().unique(),
    buildingId: uuid("building_id").notNull().references(() => buildings.id),
    /** Null exactly when the feedback is anonymous: no link to the sender anywhere. */
    residentId: uuid("resident_id").references(() => residents.id),
    anonymous: boolean("anonymous").notNull(),
    rating: integer("rating").notNull(),
    topic: text("topic").notNull(),
    message: text("message").notNull(),
    status: feedbackStatus("status").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (t) => [
    index("feedback_building_idx").on(t.buildingId),
    check("feedback_anonymous_chk", sql`${t.anonymous} = (${t.residentId} is null)`),
    check("feedback_rating_chk", sql`${t.rating} between 1 and 5`),
    check("feedback_message_chk", sql`length(${t.message}) between 1 and 1000`),
  ]
);

export const feedbackReplies = app.table(
  "feedback_replies",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    feedbackId: uuid("feedback_id").notNull().references(() => feedback.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    repliedAt: timestamp("replied_at", { withTimezone: true }).notNull(),
    repliedBy: text("replied_by").notNull(),
    body: text("body").notNull(),
  },
  (t) => [uniqueIndex("feedback_replies_position_key").on(t.feedbackId, t.position)]
);
