"use server";

import { redirect } from "next/navigation";
import { canUsePortal, findResidentByEmail, getResidentIdentity, listDemoResidents, touchResidentLogin } from "@/lib/auth/directory";
import { safeNextPath } from "@/lib/auth/next-path";
import { isDemoAuthMode } from "@/lib/auth/provider";
import { clearSession, createSession, getSession } from "@/lib/auth/session";
import type { SignInActionState } from "@/lib/auth/types";
import { validateSignIn } from "@/lib/auth/validation";
import { getToday } from "@/lib/demo-clock";
import { isDemoMode } from "@/lib/env";
import { recordSessionAudit } from "@/lib/portal/audit";

const DASHBOARD = "/resident-portal/dashboard";
// Same message for unknown e-mails and inactive accounts: never reveal which one it was.
const INVALID_CREDENTIALS_MESSAGE = "Email or password is incorrect.";
const UNAVAILABLE_MESSAGE = "We couldn't sign you in right now. Please try again.";

/** Demo sign-in exists only with DEMO_MODE=true and AUTH_MODE=mock. */
function demoLoginEnabled(): boolean {
  return isDemoMode() && isDemoAuthMode();
}

export async function signInAction(prevState: SignInActionState, formData: FormData): Promise<SignInActionState> {
  const nextSeq = prevState.status === "error" ? prevState.seq + 1 : 1;
  const emailRaw = formData.get("email");
  const passwordRaw = formData.get("password");
  const remember = formData.get("remember") === "on";

  const validation = validateSignIn({
    email: typeof emailRaw === "string" ? emailRaw : "",
    password: typeof passwordRaw === "string" ? passwordRaw : "",
  });
  if (!validation.valid) {
    return { status: "error", fieldErrors: validation.fieldErrors, seq: nextSeq };
  }
  if (!demoLoginEnabled()) {
    // No real identity provider is connected yet.
    return { status: "error", message: UNAVAILABLE_MESSAGE, seq: nextSeq };
  }

  try {
    // The password is ignored: this demo has no credentials. It is never logged or stored.
    const resident = await findResidentByEmail(validation.email);
    if (!resident || !canUsePortal(resident)) {
      return { status: "error", message: INVALID_CREDENTIALS_MESSAGE, seq: nextSeq };
    }
    await createSession(resident.id, remember);
    await touchResidentLogin(resident.id, await getToday());
    return { status: "success", redirectTo: safeNextPath(formData.get("next"), DASHBOARD, DASHBOARD) };
  } catch (err) {
    console.error("[portal-login] sign-in failed", err instanceof Error ? err.name : "unknown error");
    return { status: "error", message: UNAVAILABLE_MESSAGE, seq: nextSeq };
  }
}

/** "Demo residents" buttons. Rejected on the server unless demo login is enabled. */
export async function demoResidentSignInAction(formData: FormData): Promise<void> {
  if (!demoLoginEnabled()) redirect("/resident-portal/login");
  const id = formData.get("residentId");
  const allowed = await listDemoResidents();
  const pick = typeof id === "string" ? allowed.find((r) => r.id === id) : undefined;
  const resident = pick ? await getResidentIdentity(pick.id) : null;
  if (!resident || !canUsePortal(resident)) redirect("/resident-portal/login");
  await createSession(resident.id, true);
  await touchResidentLogin(resident.id, await getToday());
  redirect(safeNextPath(formData.get("next"), DASHBOARD, DASHBOARD));
}

export async function signOutAction(): Promise<void> {
  const session = await getSession();
  if (session?.viewAs) {
    // Leaving a staff preview is audited like "Exit".
    await recordSessionAudit(session.viewAs.staffId, session.residentId, "exit");
    await clearSession();
    redirect(`/admin/residents/${encodeURIComponent(session.residentId)}`);
  }
  await clearSession();
  redirect("/resident-portal/login");
}
