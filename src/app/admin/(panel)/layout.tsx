import { PanelShell } from "@/components/admin/PanelShell";
import { AdminDataProvider } from "@/components/admin/store";
import { loadAdminData } from "@/lib/admin/server/load";
import { isDemoMode } from "@/lib/env";

// Every request re-checks the staff session and reads the shared database.
export const dynamic = "force-dynamic";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const { staff, state } = await loadAdminData();
  const profile = { email: staff.email, name: staff.name, initials: staff.initials, role: staff.role, roleLabel: staff.roleLabel, buildings: staff.buildings };
  return (
    <AdminDataProvider initialState={state} profile={profile} demoMode={isDemoMode()}>
      <PanelShell>{children}</PanelShell>
    </AdminDataProvider>
  );
}
