"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { AdminUiProvider, useUi } from "@/components/admin/AdminProvider";
import { resetDemoAction } from "@/lib/admin/server/actions";
import { fmtLongDay } from "@/lib/admin/time";

export interface DemoBarInfo {
  todayIso: string;
  /** Administrators only. */
  canReset: boolean;
}

function DemoBar({ demo }: { demo: DemoBarInfo }) {
  const ui = useUi();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const reset = async () => {
    const ok = await ui.ask({
      title: "Reset demo data?",
      body: "Restores the sample residents, requests, payments, renewals, audit log, Outbox and files for everyone using the demo (staff panel and resident portal). Uploaded files are deleted.",
      confirmLabel: "Reset demo",
      tone: "danger",
    });
    if (!ok) return;
    setBusy(true);
    const res = await resetDemoAction().catch(() => ({ ok: false, error: "The demo could not be reset. Try again." }));
    setBusy(false);
    if (res.ok) {
      ui.toast("Demo data reset");
      router.refresh();
    } else ui.toast(res.error ?? "The demo could not be reset.", "err");
  };
  return (
    <div className="demobar" role="region" aria-label="Preview controls">
      <span>
        <strong>PREVIEW</strong> · Staff portal (admin panel) · Demo data — no real residents, payments or emails
      </span>
      <span className="row" style={{ gap: 8 }}>
        <span>Demo date: {fmtLongDay(demo.todayIso)}</span>
        {demo.canReset ? (
          <button type="button" onClick={reset} disabled={busy} aria-busy={busy}>
            {busy ? "Resetting…" : "Reset demo"}
          </button>
        ) : null}
      </span>
    </div>
  );
}

/** Client root of /admin: dialogs, toasts and the demo bar (DEMO_MODE only). */
export function AdminRoot({ demo, children }: { demo: DemoBarInfo | null; children: ReactNode }) {
  return (
    <div className="adm">
      <AdminUiProvider>
        {demo ? <DemoBar demo={demo} /> : null}
        {children}
      </AdminUiProvider>
    </div>
  );
}
