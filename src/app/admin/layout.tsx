import type { Metadata } from "next";
import { AdminRoot } from "@/components/admin/AdminRoot";
import { getStaffSession } from "@/lib/auth/staff-session";
import { getToday } from "@/lib/demo-clock";
import { isDemoMode } from "@/lib/env";
import "./admin.css";

// Staff panel. Not linked from the public menu; reach it at /admin. Not indexed.
export const metadata: Metadata = {
  title: "Staff portal (demo)",
  robots: { index: false, follow: false, nocache: true },
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const demoMode = isDemoMode();
  const [staff, todayIso] = demoMode ? await Promise.all([getStaffSession(), getToday()]) : [null, null];
  return (
    <AdminRoot demo={demoMode ? { todayIso: todayIso!, canReset: staff?.role === "admin" } : null}>
      {children}
    </AdminRoot>
  );
}
