import { cookies } from "next/headers";
import {
  AUTH_BYPASS,
  BYPASS_RESIDENT_EMAIL,
  BYPASS_RESIDENT_SESSION_ID,
} from "@/lib/auth/bypass";
import { getAuthProvider } from "@/lib/auth/provider";
import type { Session } from "@/lib/auth/types";

export const SESSION_COOKIE_NAME = "jg_session";
const REMEMBER_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;
const COOKIE_PATH = "/resident-portal";

export async function createSession(
  session: Session,
  remember: boolean
): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, session.id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: COOKIE_PATH,
    ...(remember ? { maxAge: REMEMBER_MAX_AGE_SECONDS } : {}),
  });
}

export async function getSessionId(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get(SESSION_COOKIE_NAME)?.value ?? null;
}

function bypassSession(): Session {
  const now = Date.now();
  return {
    id: BYPASS_RESIDENT_SESSION_ID,
    email: BYPASS_RESIDENT_EMAIL,
    createdAt: now,
    expiresAt: now + 1000 * 60 * 60 * 24,
  };
}

export async function getSession(): Promise<Session | null> {
  const id = await getSessionId();
  if (!id) {
    return AUTH_BYPASS ? bypassSession() : null;
  }

  const provider = getAuthProvider();
  const session = await provider.verifySession(id);
  return session ?? (AUTH_BYPASS ? bypassSession() : null);
}

export async function clearSession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete({
    name: SESSION_COOKIE_NAME,
    path: COOKIE_PATH,
  });
}
