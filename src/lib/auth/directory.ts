import "server-only";

// Who can sign in: staff users and residents read from the database (DATA_MODE=db) or
// from the seed (DATA_MODE=memory, tests). Passwords are never stored or checked.

import { and, asc, eq, sql, type SQL } from "drizzle-orm";
import { createAdminSeed } from "@/lib/data/admin-demo";
import { DEMO_PROFILES } from "@/lib/admin/demo-profiles";
import type { BuildingScope, DemoProfile, StaffRole } from "@/lib/admin/types";
import { getDb } from "@/lib/db/client";
import * as t from "@/lib/db/schema";
import { initialsOf } from "@/lib/db/mappers/labels";
import { getDataMode } from "@/lib/env";

export interface StaffIdentity extends DemoProfile {
  /** Staff ref (SU-1). */
  id: string;
  active: boolean;
}

export interface ResidentIdentity {
  /** Resident ref (dr). */
  id: string;
  fullName: string;
  firstName: string;
  initials: string;
  email: string | null;
  leaseId: string;
  leaseStatus: "active" | "notice" | "moving_out" | "former";
  buildingId: string;
  buildingName: string;
  unitLabel: string;
  portal: "invited" | "active" | "disabled";
  isPrimary: boolean;
}

export interface DemoResidentButton {
  id: string;
  fullName: string;
  email: string;
  label: string;
}

/* ---------------- staff ---------------- */

async function staffRows(where?: SQL) {
  const db = getDb();
  const rows = await db
    .select()
    .from(t.staffUsers)
    .where(where)
    .orderBy(asc(t.staffUsers.position), asc(t.staffUsers.ref));
  const out: (StaffIdentity & { demoProfile: boolean })[] = [];
  for (const s of rows) {
    let buildings: BuildingScope = "all";
    if (!s.allBuildings) {
      const access = await db
        .select({ ref: t.buildings.ref })
        .from(t.staffBuildingAccess)
        .innerJoin(t.buildings, eq(t.buildings.id, t.staffBuildingAccess.buildingId))
        .where(eq(t.staffBuildingAccess.staffId, s.id))
        .orderBy(asc(t.buildings.position));
      buildings = access.map((a) => a.ref);
    }
    out.push({
      id: s.ref,
      name: s.name,
      email: s.email,
      initials: s.initials,
      role: s.role as StaffRole,
      roleLabel: s.roleLabel,
      buildings,
      active: s.active,
      demoProfile: s.demoProfile,
    });
  }
  return out;
}

function memoryStaff(): (StaffIdentity & { demoProfile: boolean })[] {
  return DEMO_PROFILES.map((p, i) => ({ ...p, id: `SU-${i + 1}`, active: true, demoProfile: true }));
}

export async function getStaff(ref: string): Promise<StaffIdentity | null> {
  if (getDataMode() === "memory") return memoryStaff().find((s) => s.id === ref) ?? null;
  const [s] = await staffRows(eq(t.staffUsers.ref, ref));
  return s ?? null;
}

export async function findStaffByEmail(email: string): Promise<StaffIdentity | null> {
  const e = email.trim().toLowerCase();
  if (getDataMode() === "memory") return memoryStaff().find((s) => s.email === e) ?? null;
  const [s] = await staffRows(sql`lower(${t.staffUsers.email}) = ${e}`);
  return s ?? null;
}

/** Profiles shown as buttons on /admin/login. */
export async function listDemoStaff(): Promise<StaffIdentity[]> {
  const all = getDataMode() === "memory" ? memoryStaff() : await staffRows(eq(t.staffUsers.demoProfile, true));
  return all.filter((s) => s.demoProfile && s.active);
}

/* ---------------- residents ---------------- */

function memoryResident(ref?: string, email?: string): ResidentIdentity | null {
  const s = createAdminSeed();
  const r = s.residents.find((x) => (ref ? x.id === ref : x.email?.toLowerCase() === email));
  if (!r) return null;
  const l = s.leases.find((x) => x.id === r.leaseId)!;
  const b = s.buildings.find((x) => x.id === l.buildingId)!;
  const u = s.units.find((x) => x.id === l.unitId);
  return {
    id: r.id,
    fullName: r.fullName,
    firstName: r.fullName.split(" ")[0],
    initials: initialsOf(r.fullName),
    email: r.email,
    leaseId: l.id,
    leaseStatus: l.status,
    buildingId: b.id,
    buildingName: b.name,
    unitLabel: u?.label ?? l.unitId.split(":")[1],
    portal: r.portal,
    isPrimary: r.isPrimary,
  };
}

async function residentWhere(cond: SQL): Promise<ResidentIdentity | null> {
  const db = getDb();
  const [row] = await db
    .select({
      ref: t.residents.ref,
      fullName: t.residents.fullName,
      email: t.residents.email,
      leaseRef: t.leases.ref,
      leaseStatus: t.leases.status,
      buildingRef: t.buildings.ref,
      buildingName: t.buildings.name,
      unitLabel: t.units.label,
      portal: t.portalAccounts.status,
      role: t.leaseResidents.role,
    })
    .from(t.residents)
    .innerJoin(t.leaseResidents, eq(t.leaseResidents.residentId, t.residents.id))
    .innerJoin(t.leases, eq(t.leases.id, t.leaseResidents.leaseId))
    .innerJoin(t.buildings, eq(t.buildings.id, t.leases.buildingId))
    .innerJoin(t.units, eq(t.units.id, t.leases.unitId))
    .leftJoin(t.portalAccounts, eq(t.portalAccounts.residentId, t.residents.id))
    .where(cond)
    .limit(1);
  if (!row) return null;
  return {
    id: row.ref,
    fullName: row.fullName,
    firstName: row.fullName.split(" ")[0],
    initials: initialsOf(row.fullName),
    email: row.email,
    leaseId: row.leaseRef,
    leaseStatus: row.leaseStatus,
    buildingId: row.buildingRef,
    buildingName: row.buildingName,
    unitLabel: row.unitLabel,
    portal: row.portal ?? "invited",
    isPrimary: row.role === "primary",
  };
}

export async function getResidentIdentity(ref: string): Promise<ResidentIdentity | null> {
  if (getDataMode() === "memory") return memoryResident(ref);
  return residentWhere(eq(t.residents.ref, ref));
}

export async function findResidentByEmail(email: string): Promise<ResidentIdentity | null> {
  const e = email.trim().toLowerCase();
  if (getDataMode() === "memory") return memoryResident(undefined, e);
  return residentWhere(sql`lower(${t.residents.email}) = ${e}`);
}

/** True when the resident may use the portal (active account on a current lease). */
export function canUsePortal(r: ResidentIdentity): boolean {
  return r.portal === "active" && r.leaseStatus !== "former";
}

/** Residents shown as "Demo residents" buttons on the portal login. */
export async function listDemoResidents(): Promise<DemoResidentButton[]> {
  if (getDataMode() === "memory") {
    return ["dr", "ar", "lw"]
      .map((ref) => memoryResident(ref))
      .filter((r): r is ResidentIdentity => !!r && !!r.email && canUsePortal(r))
      .map((r) => ({ id: r.id, fullName: r.fullName, email: r.email!, label: `Unit ${r.unitLabel} · ${r.buildingName}` }));
  }
  const db = getDb();
  const rows = await db
    .select({
      ref: t.residents.ref,
      fullName: t.residents.fullName,
      email: t.residents.email,
      unitLabel: t.units.label,
      buildingName: t.buildings.name,
      leaseStatus: t.leases.status,
    })
    .from(t.portalAccounts)
    .innerJoin(t.residents, eq(t.residents.id, t.portalAccounts.residentId))
    .innerJoin(t.leaseResidents, eq(t.leaseResidents.residentId, t.residents.id))
    .innerJoin(t.leases, eq(t.leases.id, t.leaseResidents.leaseId))
    .innerJoin(t.units, eq(t.units.id, t.leases.unitId))
    .innerJoin(t.buildings, eq(t.buildings.id, t.leases.buildingId))
    .where(and(eq(t.portalAccounts.demoLogin, true), eq(t.portalAccounts.status, "active")))
    .orderBy(asc(t.buildings.position), asc(t.leaseResidents.position), asc(t.residents.createdAt));
  return rows
    .filter((r) => r.email && r.leaseStatus !== "former")
    .map((r) => ({ id: r.ref, fullName: r.fullName, email: r.email!, label: `Unit ${r.unitLabel} · ${r.buildingName}` }));
}

/** Records the login on the portal account (last visit = demo day). */
export async function touchResidentLogin(ref: string, demoTodayIso: string): Promise<void> {
  if (getDataMode() === "memory") return;
  await getDb()
    .update(t.portalAccounts)
    .set({ lastLoginAt: new Date(), lastVisitOn: demoTodayIso })
    .where(sql`${t.portalAccounts.residentId} = (select id from app.residents where ref = ${ref})`);
}
