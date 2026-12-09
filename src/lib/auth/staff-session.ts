import "server-only";

// Staff panel session: httpOnly cookie jg_staff_session (path /admin) holding a token
// signed with SESSION_SECRET that carries only the staff ref and expiry. Replaces the old
// browser-held identity. Every read re-checks the staff user in the database.

import { cache } from "react";
import { cookies } from "next/headers";
import { getStaff, type StaffIdentity } from "@/lib/auth/directory";
import { STAFF_COOKIE, STAFF_COOKIE_PATH, signToken, verifyToken } from "@/lib/auth/token";
import { getSessionSecret } from "@/lib/env";

const REMEMBER_SECONDS = 60 * 60 * 24 * 14;
const SHORT_SECONDS = 60 * 60 * 10;

export async function createStaffSession(staffRef: string, remember: boolean): Promise<void> {
  const ttl = remember ? REMEMBER_SECONDS : SHORT_SECONDS;
  const token = await signToken({ k: "staff", sub: staffRef, exp: Math.floor(Date.now() / 1000) + ttl }, getSessionSecret());
  const store = await cookies();
  store.set(STAFF_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: STAFF_COOKIE_PATH,
    ...(remember ? { maxAge: ttl } : {}),
  });
}

export const getStaffSession = cache(async (): Promise<StaffIdentity | null> => {
  const store = await cookies();
  const payload = await verifyToken(store.get(STAFF_COOKIE)?.value, getSessionSecret(), "staff");
  if (!payload) return null;
  const staff = await getStaff(payload.sub);
  return staff && staff.active ? staff : null;
});

export async function clearStaffSession(): Promise<void> {
  const store = await cookies();
  store.delete({ name: STAFF_COOKIE, path: STAFF_COOKIE_PATH });
}
