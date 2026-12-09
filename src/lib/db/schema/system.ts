import { index, integer, jsonb, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { buildings } from "@/lib/db/schema/core";
import { app, auditEntity, outboxStatus } from "@/lib/db/schema/enums";

/** E-mails the app would send. Nothing is delivered: status stays not_sent (or failed without a recipient). */
export const outbox = app.table(
  "outbox",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ref: text("ref").notNull().unique(),
    toAddress: text("to_address").notNull(),
    subject: text("subject").notNull(),
    body: text("body").notNull(),
    source: text("source").notNull(),
    status: outboxStatus("status").notNull().default("not_sent"),
    attempts: integer("attempts").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("outbox_created_idx").on(t.createdAt)]
);

/** Insert-only (a trigger rejects UPDATE and DELETE). */
export const auditLog = app.table(
  "audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ref: text("ref").notNull().unique(),
    at: timestamp("at", { withTimezone: true }).notNull(),
    actor: text("actor").notNull(),
    entity: auditEntity("entity").notNull(),
    targetRef: text("target_ref").notNull(),
    action: text("action").notNull(),
    change: text("change"),
    /** Null = all buildings. */
    buildingId: uuid("building_id").references(() => buildings.id, { onDelete: "set null" }),
  },
  (t) => [index("audit_log_at_idx").on(t.at), index("audit_log_target_idx").on(t.targetRef)]
);

export const emailTemplates = app.table("email_templates", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  position: integer("position").notNull().default(0),
});

/**
 * Small global settings: `policies` and `demo_clock` (jsonb: one row each, read whole,
 * never filtered by field). The ref sequence lives in app.ref_seq.
 */
export const settings = app.table("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").$type<Record<string, unknown>>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
