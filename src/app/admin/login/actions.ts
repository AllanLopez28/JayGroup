"use server";

import { redirect } from "next/navigation";
import { findStaffByEmail, listDemoStaff } from "@/lib/auth/directory";
import { safeNextPath } from "@/lib/auth/next-path";
import { isDemoAuthMode } from "@/lib/auth/provider";
import { clearStaffSession, createStaffSession } from "@/lib/auth/staff-session";
import { isDemoMode } from "@/lib/env";

export type StaffSignInState = { status: "idle" } | { status: "error"; message: string; seq: number };

const PANEL = "/admin";
const GENERIC = "We couldn't sign you in with that work e-mail.";

function demoLoginEnabled(): boolean {
  return isDemoMode() && isDemoAuthMode();
}

/** Typed work e-mail. The password is ignored, never logged and never stored. */
export async function staffSignInAction(prev: StaffSignInState, formData: FormData): Promise<StaffSignInState> {
  const seq = prev.status === "error" ? prev.seq + 1 : 1;
  if (!demoLoginEnabled()) return { status: "error", message: "Staff sign-in is not available.", seq };
  const email = formData.get("email");
  const password = formData.get("password");
  if (typeof email !== "string" || !/^[^\s@]+@jaygroupny\.com$/i.test(email.trim()) || email.length > 254) {
    return { status: "error", message: "Use your @jaygroupny.com work e-mail.", seq };
  }
  if (typeof password !== "string" || !password) {
    return { status: "error", message: "Enter any password — this demo does not check it.", seq };
  }
  let ok = false;
  try {
    const staff = await findStaffByEmail(email);
    if (staff?.active) {
      await createStaffSession(staff.id, formData.get("remember") === "on");
      ok = true;
    }
  } catch (err) {
    console.error("[admin-login] sign-in failed", err instanceof Error ? err.name : "unknown error");
    return { status: "error", message: "We couldn't sign you in right now. Please try again.", seq };
  }
  if (!ok) return { status: "error", message: GENERIC, seq };
  redirect(safeNextPath(formData.get("next"), PANEL, PANEL));
}

/** Demo profile buttons. Rejected on the server unless demo login is enabled. */
export async function staffDemoSignInAction(formData: FormData): Promise<void> {
  if (!demoLoginEnabled()) redirect("/admin/login");
  const id = formData.get("staffId");
  const staff = typeof id === "string" ? (await listDemoStaff()).find((s) => s.id === id) : undefined;
  if (!staff) redirect("/admin/login");
  await createStaffSession(staff.id, formData.get("remember") === "on");
  redirect(safeNextPath(formData.get("next"), PANEL, PANEL));
}

export async function staffSignOutAction(): Promise<void> {
  await clearStaffSession();
  redirect("/admin/login");
}
