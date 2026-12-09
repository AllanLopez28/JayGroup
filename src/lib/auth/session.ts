import "server-only";

// Resident portal session: httpOnly cookie jg_session (path /resident-portal) holding a
// token signed with SESSION_SECRET that carries only the resident ref and expiry. Every
// read re-checks the resident in the database (account active, lease current).

import { cache } from "react";
import { cookies } from "next/headers";
import { canUsePortal, getResidentIdentity, getStaff, type ResidentIdentity } from "@/lib/auth/directory";
import { RESIDENT_COOKIE, RESIDENT_COOKIE_PATH, signToken, verifyToken } from "@/lib/auth/token";
import { getSessionSecret } from "@/lib/env";

const REMEMBER_SECONDS = 60 * 60 * 24 * 30;
const SHORT_SECONDS = 60 * 60 * 12;
/** Staff previews expire quickly: the staff cookie is not visible under /resident-portal. */
const VIEW_AS_SECONDS = 60 * 60 * 2;

export interface ResidentSession extends ResidentIdentity {
  /** Resident ref, kept as `id` for older callers. */
  residentId: string;
  /** Set when a staff member previews the portal: every resident action is refused. */
  viewAs: { staffId: string; staffName: string } | null;
}

/** Signs the resident in (or starts a staff preview when `viewAs` is a staff ref). */
export async function createSession(residentRef: string, remember: boolean, viewAs?: string): Promise<void> {
  const ttl = viewAs ? VIEW_AS_SECONDS : remember ? REMEMBER_SECONDS : SHORT_SECONDS;
  const token = await signToken(
    { k: "resident", sub: residentRef, exp: Math.floor(Date.now() / 1000) + ttl, ...(viewAs ? { va: viewAs } : {}) },
    getSessionSecret()
  );
  const store = await cookies();
  store.set(RESIDENT_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: RESIDENT_COOKIE_PATH,
    ...(remember && !viewAs ? { maxAge: ttl } : {}),
  });
}

export const getSession = cache(async (): Promise<ResidentSession | null> => {
  const store = await cookies();
  const payload = await verifyToken(store.get(RESIDENT_COOKIE)?.value, getSessionSecret(), "resident");
  if (!payload) return null;
  const resident = await getResidentIdentity(payload.sub);
  if (!resident) return null;
  if (payload.va) {
    const staff = await getStaff(payload.va);
    // Only active admins and managers may preview, and the lease must still exist.
    if (!staff || !staff.active || (staff.role !== "admin" && staff.role !== "manager")) return null;
    if (staff.buildings !== "all" && !staff.buildings.includes(resident.buildingId)) return null;
    return { ...resident, residentId: resident.id, viewAs: { staffId: staff.id, staffName: staff.name } };
  }
  if (!canUsePortal(resident)) return null;
  return { ...resident, residentId: resident.id, viewAs: null };
});

export const READ_ONLY_PREVIEW_MESSAGE = "This is a staff preview of the resident portal. Actions are disabled.";

/** For resident actions: the signed-in resident, refusing staff previews. */
export async function getWritableSession(): Promise<{ ok: true; session: ResidentSession } | { ok: false; error: string }> {
  const session = await getSession();
  if (!session) return { ok: false, error: "Your session has expired. Please sign in again." };
  if (session.viewAs) return { ok: false, error: READ_ONLY_PREVIEW_MESSAGE };
  return { ok: true, session };
}

export async function clearSession(): Promise<void> {
  const store = await cookies();
  store.delete({ name: RESIDENT_COOKIE, path: RESIDENT_COOKIE_PATH });
}
