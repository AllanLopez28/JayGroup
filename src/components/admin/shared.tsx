"use client";

// Pieces shared by several views: document opening and the view-as-resident button.

import { useAdmin } from "@/components/admin/AdminProvider";
import { Icon } from "@/components/admin/icons";
import { startViewAsAction } from "@/lib/admin/server/actions";
import type { AdminDocument } from "@/lib/admin/types";

/** Opens a document through the staff file route (scope-checked, 60-second signed link). */
export function useOpenDocument() {
  return (doc: AdminDocument) => {
    window.open(`/admin/files/document/${encodeURIComponent(doc.id)}`, "_blank", "noopener");
  };
}

/**
 * "View as resident": opens the real resident portal for this resident, read-only, with a
 * staff preview strip. Administrators and managers only; entering and leaving are audited.
 */
export function ViewAsResidentButton({ residentId }: { residentId: string }) {
  const { profile, ask, toast } = useAdmin();
  const allowed = profile.role === "admin" || profile.role === "manager";
  const go = async () => {
    const ok = await ask({
      title: "View the portal as this resident?",
      body: "Opens the real resident portal in read-only mode: actions are disabled. Entering and leaving are recorded in the audit log.",
      confirmLabel: "Open portal",
    });
    if (!ok) return;
    const res = await startViewAsAction(residentId).catch(() => ({ error: "We couldn't open the portal. Try again." }));
    if (res?.error) toast(res.error, "err");
  };
  return (
    <button className="abtn ghost sm" type="button" disabled={!allowed} title={allowed ? undefined : "Administrators and managers only"} onClick={go}>
      <Icon name="eye" />View as resident
    </button>
  );
}
