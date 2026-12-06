// DEMO identities and capabilities for the staff panel.
// These are presentation profiles, NOT authorization: everything runs in the browser
// and can be bypassed. TODO(auth): replace with a server-verified staff session
// (Microsoft 365 / Google, TODO(client)) and server-side checks per action and building.

import type { BuildingScope, Capability, DemoProfile, StaffRole } from "@/lib/admin/types";

export const STAFF_EMAIL_DOMAIN = "jaygroupny.com";
export const FLEET_ID = "the-fleet";

export const DEMO_PROFILES: readonly DemoProfile[] = [
  { email: "admin@jaygroupny.com", name: "Admin", initials: "AD", role: "admin", roleLabel: "Admin · all buildings", buildings: "all" },
  { email: "mimi@jaygroupny.com", name: "Mimi", initials: "MI", role: "manager", roleLabel: "Leasing manager · The Fleet Brooklyn", buildings: [FLEET_ID] },
  { email: "frontdesk.fleet@jaygroupny.com", name: "Front desk · Fleet", initials: "FD", role: "staff", roleLabel: "Front desk · The Fleet Brooklyn", buildings: [FLEET_ID] },
  { email: "viewer@jaygroupny.com", name: "Viewer", initials: "VW", role: "readonly", roleLabel: "Read only · all buildings", buildings: "all" },
];

/** Static demo capability matrix (from the reference). */
export const CAPABILITIES: Readonly<Record<StaffRole, readonly Capability[]>> = {
  admin: ["money", "edit", "approve", "refund", "keys", "renew", "publish", "system", "demo"],
  manager: ["money", "edit", "approve", "refund", "keys", "renew", "publish"],
  staff: ["keys"],
  readonly: ["money"],
};

export function can(profile: DemoProfile | null | undefined, cap: Capability): boolean {
  return !!profile && CAPABILITIES[profile.role].includes(cap);
}

export function scopeIncludes(scope: BuildingScope, buildingId: string): boolean {
  return scope === "all" || scope.includes(buildingId);
}

export function isStaffEmail(email: string): boolean {
  return /^[^\s@]+@jaygroupny\.com$/i.test(email.trim());
}

/** Known demo profile, or the reference fallback: a Fleet front-desk profile. */
export function resolveProfile(email: string): DemoProfile | null {
  const e = email.trim().toLowerCase();
  if (!isStaffEmail(e)) {
    return null;
  }
  const known = DEMO_PROFILES.find((p) => p.email === e);
  if (known) {
    return known;
  }
  const local = e.split("@")[0];
  return {
    email: e,
    name: local,
    initials: local.slice(0, 2).toUpperCase(),
    role: "staff",
    roleLabel: "Staff · The Fleet Brooklyn (demo fallback)",
    buildings: [FLEET_ID],
  };
}

/** Audit actor id, e.g. "staff:mimi". */
export function actorOf(profile: DemoProfile): string {
  return `staff:${profile.email.split("@")[0].split(".")[0]}`;
}

/** Profile used by tests and by automated "system" steps. */
export const SYSTEM_PROFILE: DemoProfile = {
  email: "system@jaygroupny.com",
  name: "System",
  initials: "SY",
  role: "admin",
  roleLabel: "System",
  buildings: "all",
};
