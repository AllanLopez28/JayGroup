import { sql } from "drizzle-orm";
import { boolean, check, date, index, integer, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { buildings, leases } from "@/lib/db/schema/core";
import { app, documentScope, documentSource } from "@/lib/db/schema/enums";

export const documents = app.table(
  "documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ref: text("ref").notNull().unique(),
    scope: documentScope("scope").notNull(),
    /** Building documents: true = every building, else see document_buildings. */
    allBuildings: boolean("all_buildings").notNull().default(false),
    leaseId: uuid("lease_id").references(() => leases.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    meta: text("meta").notNull().default(""),
    updatedOn: date("updated_on", { mode: "string" }).notNull(),
    version: integer("version").notNull().default(1),
    flag: text("flag").notNull().default(""),
    visible: boolean("visible").notNull().default(true),
    downloads: integer("downloads").notNull().default(0),
    lead: boolean("lead").notNull().default(false),
    auto: boolean("auto").notNull().default(false),
    source: documentSource("source").notNull(),
    /** Private object key in Supabase Storage (never the user's file name). */
    storageKey: text("storage_key"),
    /** Original file name: metadata only. */
    fileName: text("file_name"),
    mime: text("mime"),
    bytes: integer("bytes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("documents_lease_idx").on(t.leaseId),
    check("documents_scope_chk", sql`(${t.scope} = 'lease') = (${t.leaseId} is not null)`),
    check("documents_bytes_chk", sql`${t.bytes} is null or ${t.bytes} <= 10485760`),
  ]
);

export const documentBuildings = app.table(
  "document_buildings",
  {
    documentId: uuid("document_id").notNull().references(() => documents.id, { onDelete: "cascade" }),
    buildingId: uuid("building_id").notNull().references(() => buildings.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.documentId, t.buildingId] })]
);
