"use client";

import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { AdminUiProvider, useUi } from "@/components/admin/AdminProvider";
import { adminStore, useAdminSnapshot } from "@/components/admin/store";
import { fmtLongDay } from "@/lib/admin/time";

function DemoBar() {
  const snap = useAdminSnapshot();
  const ui = useUi();
  const reset = async () => {
    const ok = await ui.ask({
      title: "Reset demo data?",
      body: "Restores the sample residents, requests, counters, audit log and Outbox of this panel in this browser. The resident portal is not touched. Uploaded files are discarded.",
      confirmLabel: "Reset demo",
      tone: "danger",
    });
    if (ok) {
      adminStore.reset();
      ui.toast("Demo data reset");
    }
  };
  return (
    <div className="demobar" role="region" aria-label="Preview controls">
      <span>
        <strong>PREVIEW</strong> · Staff portal (admin panel) · Demo data — no real residents, payments or emails
      </span>
      <span className="row" style={{ gap: 8 }}>
        {snap ? <span>Demo date: {fmtLongDay(snap.state.todayIso)}</span> : null}
        <button type="button" onClick={reset} disabled={!snap}>
          Reset demo
        </button>
      </span>
    </div>
  );
}

function RecoveredNotice() {
  const snap = useAdminSnapshot();
  const ui = useUi();
  useEffect(() => {
    if (snap?.recovered) {
      ui.toast("Saved demo data was incompatible with this version and was replaced by the sample data.", "err");
      adminStore.dismissRecovered();
    }
  }, [snap?.recovered, ui]);
  return null;
}

const noopSubscribe = () => () => {};

/** Client root of /admin. Renders nothing data-dependent until mounted (no SSR reads). */
export function AdminRoot({ children }: { children: ReactNode }) {
  // true on the client, false during SSR and hydration: no window/localStorage reads on the server.
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);
  return (
    <div className="adm">
      <AdminUiProvider>
        <DemoBar />
        {mounted ? (
          <>
            <RecoveredNotice />
            {children}
          </>
        ) : (
          <div className="boot" aria-busy="true">
            Loading staff panel preview…
          </div>
        )}
      </AdminUiProvider>
    </div>
  );
}
