import { AdminLogin } from "@/components/admin/AdminLogin";
import { listDemoStaff } from "@/lib/auth/directory";
import { isDemoAuthMode } from "@/lib/auth/provider";
import { getStaffSession } from "@/lib/auth/staff-session";
import { isDemoMode } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function AdminLoginPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const params = await searchParams;
  const demo = isDemoMode() && isDemoAuthMode();
  const [profiles, current] = await Promise.all([demo ? listDemoStaff() : Promise.resolve([]), getStaffSession()]);
  return (
    <AdminLogin
      demo={demo}
      profiles={profiles.map((p) => ({ id: p.id, email: p.email, roleLabel: p.roleLabel, role: p.role }))}
      currentName={current?.name ?? null}
      nextPath={typeof params.next === "string" ? params.next : undefined}
    />
  );
}
