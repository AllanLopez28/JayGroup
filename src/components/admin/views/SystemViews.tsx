"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAdmin } from "@/components/admin/AdminProvider";
import { resetDemoAction } from "@/lib/admin/server/actions";
import { PageHead, capTitle } from "@/components/admin/ui";
import { addDays, fmtLongDay } from "@/lib/admin/time";

/* ================= spaces ================= */

// PrimeReact redesign (list, detail and drawers) lives in SpacesList.tsx.
export { SpacesView } from "./SpacesList";

/* ================= outbox ================= */

// PrimeReact redesign (list + reading pane) lives in OutboxList.tsx.
export { OutboxView } from "./OutboxList";

/* ================= audit ================= */

// PrimeReact redesigns live in AuditLog.tsx and SettingsPanel.tsx.
export { AuditLogView } from "./AuditLog";
export { SettingsView } from "./SettingsPanel";

/* ================= demo tools ================= */

export function DemoToolsView() {
  const { state, can, act, ask, toast, profile, snapshot } = useAdmin();
  const router = useRouter();
  // Demo tools exist only with DEMO_MODE=true; the server refuses them otherwise.
  const demo = can("demo") && snapshot.demoMode;
  const [date, setDate] = useState(addDays(state.todayIso, 1));
  const t = capTitle("demo", demo);
  const tools: { title: string; body: string; label: string; run: () => void; edit?: boolean }[] = [
    {
      title: "Reset all demo data",
      body: "Back to the seeded state for everyone: data, counters, audit log, Outbox and uploaded files, in the staff panel and the resident portal. Administrators only.",
      label: "Reset",
      run: async () => {
        if (profile.role !== "admin") {
          toast("Only administrators can reset the demo.", "err");
          return;
        }
        if (await ask({ title: "Reset the demo?", body: "Every change made by anyone in the demo is lost.", confirmLabel: "Reset", tone: "danger" })) {
          const res = await resetDemoAction().catch(() => ({ ok: false, error: "The demo could not be reset." }));
          if (res.ok) {
            toast("Demo data reset");
            router.refresh();
          } else toast(res.error ?? "The demo could not be reset.", "err");
        }
      },
    },
    { title: "Expire holds now", body: "Declines every booking whose card hold passed its approval deadline (simulated release).", label: "Run", run: () => act("releaseExpiredHolds"), edit: true },
    { title: "Generate 5 requests", body: "Adds bookings, key requests and feedback (one anonymous) at The Fleet Brooklyn.", label: "Generate", run: () => act("generateDemoRequests") },
  ];
  return (
    <>
      <PageHead eyebrow="System" title="Demo tools" lead="Walk through flows end to end. Changes are saved in the shared demo database: the resident portal sees them too. Simulations are recorded as “system”." />
      <div className="grid2e">
        {tools.map((x) => {
          const allowed = x.edit ? can("edit") || demo : demo;
          return (
            <section key={x.title} className="card">
              <h2>{x.title}</h2>
              <p className="muted" style={{ margin: "6px 0 14px" }}>{x.body}</p>
              <button className="abtn ghost sm" type="button" disabled={!allowed} title={allowed ? undefined : t} onClick={x.run}>{x.label}</button>
            </section>
          );
        })}
        <section className="card">
          <h2>Demo clock</h2>
          <p className="muted" style={{ margin: "6px 0 14px" }}>Today is <b>{fmtLongDay(state.todayIso)}</b> for every countdown in this panel. It only moves forward; new months charge rent (autopay pays on the 1st) and scheduled announcements publish. The site&apos;s real clock is not changed.</p>
          <div className="row">
            <button className="abtn ghost sm" type="button" disabled={!demo} title={t} onClick={() => act("advanceDemoClock", 1)}>+1 day</button>
            <button className="abtn ghost sm" type="button" disabled={!demo} title={t} onClick={() => act("advanceDemoClock", 7)}>+1 week</button>
            <input className="rc" type="date" aria-label="Demo date" min={addDays(state.todayIso, 1)} value={date} onChange={(e) => setDate(e.target.value)} style={{ minHeight: 40 }} />
            <button className="abtn sm" type="button" disabled={!demo} title={t} onClick={() => act("setDemoDate", date)}>Set date</button>
          </div>
        </section>
        <section className="card">
          <h2>Renewals</h2>
          <p className="muted" style={{ margin: "6px 0 0" }}>There is no “jump to any stage” shortcut: renewals move only through valid transitions. Use the “Simulate the resident” card on each renewal to play the resident&apos;s side.</p>
        </section>
      </div>
    </>
  );
}
