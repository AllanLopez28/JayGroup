import { sql } from "drizzle-orm";
import { boolean, check, date, index, integer, primaryKey, text, timestamp, uniqueIndex, uuid, bigint } from "drizzle-orm/pg-core";
import { app, leaseResidentRole, leaseStatus, portalAccess, staffRole, unitStatus } from "@/lib/db/schema/enums";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const cents = (name: string) => bigint(name, { mode: "number" });

/* ---------------- staff ---------------- */

export const staffUsers = app.table(
  "staff_users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ref: text("ref").notNull().unique(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    initials: text("initials").notNull(),
    role: staffRole("role").notNull(),
    roleLabel: text("role_label").notNull(),
    /** true = every building; otherwise see staff_building_access. */
    allBuildings: boolean("all_buildings").notNull().default(false),
    active: boolean("active").notNull().default(true),
    /** Shown as a login button on /admin/login (DEMO_MODE only). */
    demoProfile: boolean("demo_profile").notNull().default(false),
    position: integer("position").notNull().default(0),
    invitedOn: date("invited_on", { mode: "string" }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("staff_users_email_key").on(sql`lower(${t.email})`)]
);

/* ---------------- property ---------------- */

export const buildings = app.table("buildings", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** Project slug from src/lib/data/buildings.ts (e.g. the-fleet). */
  ref: text("ref").notNull().unique(),
  name: text("name").notNull(),
  hood: text("hood").notNull(),
  address: text("address").notNull(),
  photo: text("photo"),
  inDevelopment: boolean("in_development").notNull().default(false),
  sampleUnits: integer("sample_units").notNull().default(0),
  managerName: text("manager_name").notNull(),
  teamPhone: text("team_phone").notNull(),
  teamEmail: text("team_email").notNull(),
  position: integer("position").notNull().default(0),
  createdAt: createdAt(),
});

export const staffBuildingAccess = app.table(
  "staff_building_access",
  {
    staffId: uuid("staff_id").notNull().references(() => staffUsers.id, { onDelete: "cascade" }),
    buildingId: uuid("building_id").notNull().references(() => buildings.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.staffId, t.buildingId] })]
);

export const units = app.table(
  "units",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** "<building>:<label>", e.g. the-fleet:14C. */
    ref: text("ref").notNull().unique(),
    buildingId: uuid("building_id").notNull().references(() => buildings.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    floor: integer("floor").notNull(),
    status: unitStatus("status").notNull(),
    /** Current lease. FK added as DEFERRABLE in a custom migration (units ↔ leases cycle). */
    currentLeaseId: uuid("current_lease_id"),
  },
  (t) => [uniqueIndex("units_building_label_key").on(t.buildingId, t.label)]
);

export const leases = app.table(
  "leases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ref: text("ref").notNull().unique(),
    buildingId: uuid("building_id").notNull().references(() => buildings.id),
    unitId: uuid("unit_id").notNull().references(() => units.id),
    accountNumber: text("account_number").notNull().unique(),
    startDate: date("start_date", { mode: "string" }).notNull(),
    endDate: date("end_date", { mode: "string" }).notNull(),
    monthlyRentCents: cents("monthly_rent_cents").notNull(),
    securityDepositCents: cents("security_deposit_cents").notNull(),
    autopay: boolean("autopay").notNull().default(false),
    bankLabel: text("bank_label"),
    status: leaseStatus("status").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("leases_building_idx").on(t.buildingId),
    check("leases_dates_chk", sql`${t.endDate} > ${t.startDate}`),
    check("leases_rent_chk", sql`${t.monthlyRentCents} > 0`),
  ]
);

export const residents = app.table(
  "residents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ref: text("ref").notNull().unique(),
    fullName: text("full_name").notNull(),
    email: text("email"),
    phone: text("phone"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("residents_email_key").on(sql`lower(${t.email})`)]
);

export const leaseResidents = app.table(
  "lease_residents",
  {
    leaseId: uuid("lease_id").notNull().references(() => leases.id, { onDelete: "cascade" }),
    residentId: uuid("resident_id").notNull().references(() => residents.id, { onDelete: "cascade" }),
    role: leaseResidentRole("role").notNull(),
    position: integer("position").notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.leaseId, t.residentId] }),
    uniqueIndex("lease_residents_resident_key").on(t.residentId),
    uniqueIndex("lease_residents_one_primary").on(t.leaseId).where(sql`${t.role} = 'primary'`),
  ]
);

export const portalAccounts = app.table("portal_accounts", {
  id: uuid("id").primaryKey().defaultRandom(),
  residentId: uuid("resident_id")
    .notNull()
    .unique()
    .references(() => residents.id, { onDelete: "cascade" }),
  status: portalAccess("status").notNull(),
  lastVisitOn: date("last_visit_on", { mode: "string" }),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  /** Shown as a login button on /resident-portal/login (DEMO_MODE only). */
  demoLogin: boolean("demo_login").notNull().default(false),
  createdAt: createdAt(),
});
