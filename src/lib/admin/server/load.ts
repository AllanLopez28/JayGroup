import "server-only";

import { redirect } from "next/navigation";
import { scopeStateFor } from "@/lib/admin/server/scope";
import type { AdminState } from "@/lib/admin/types";
import type { StaffIdentity } from "@/lib/auth/directory";
import { getStaffSession } from "@/lib/auth/staff-session";
import { getWorldState } from "@/lib/portal/data";

/** Signed-in staff member and the data their profile may see (server only). */
export async function loadAdminData(): Promise<{ staff: StaffIdentity; state: AdminState }> {
  const staff = await getStaffSession();
  if (!staff) redirect("/admin/login");
  const state = await getWorldState();
  return { staff, state: scopeStateFor(state, staff) };
}
