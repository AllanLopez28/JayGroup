"use client";

import Link from "next/link";
import { useAdmin } from "@/components/admin/AdminProvider";
import { BookingCalendar } from "@/components/admin/BookingCalendar";
import { Icon } from "@/components/admin/icons";
import { PActivity, PCard, PKpi, PLinkButton } from "@/components/admin/prime";
import { Card, Empty, PageHead, capTitle } from "@/components/admin/ui";
import * as sel from "@/lib/admin/selectors";
import { fmtLongDay, fmtStamp } from "@/lib/admin/time";
import type { AdminAuditEntry, AdminState } from "@/lib/admin/types";

export function auditDot(a: AdminAuditEntry) {
  return a.actor.startsWith("staff") ? "staff" : a.actor.startsWith("resident") ? "" : "sys";
}

export function auditInScope(state: AdminState, scope: sel.Scope, a: AdminAuditEntry) {
  return a.buildingId === "all" ? scope.profile.buildings === "all" || scope.selected === "all" : sel.inScope(scope, a.buildingId);
}

export function OverviewView() {
  const { state, scope, profile, can, act } = useAdmin();
  const k = sel.kpis(state, scope);
  const T = sel.tasks(state, scope);
  const where = scope.selected === "all" ? "across your buildings" : `at ${sel.building(state, scope.selected)?.name ?? ""}`;
  const feed = state.audit.filter((a) => auditInScope(state, scope, a)).slice(0, 7);

  return (
    <>
      <PageHead eyebrow={fmtLongDay(state.todayIso)} title={`Good morning, ${profile.name.split(" ")[0]}.`} lead={`Here is what needs attention ${where} today.`}>
        {can("publish") ? <PLinkButton outlined href="/admin/announcements/new" label="New announcement" /> : null}
        <PLinkButton href="/admin/bookings" label="Review bookings" />
      </PageHead>

      <div className="kpis px">
        <PKpi tone="dark" label="Occupancy" value={`${k.occupancy.pct}%`} sub={`${k.occupancy.leased} of ${k.occupancy.units} sample units leased`} href="/admin/buildings" meter={k.occupancy.pct} />
        <PKpi label="Bookings to approve" value={k.bookings} sub="Holds and free-space requests" href="/admin/bookings?status=needs" />
        <PKpi tone={k.holds48 ? "alert" : undefined} label="Holds expiring < 48 h" value={k.holds48} sub="Approve or release before expiry" href="/admin/bookings?status=needs" />
        <PKpi label="Keys to prepare" value={k.keys} sub={`Paid · pickup SLA ${state.policies.keySlaBusinessDays} business days`} href="/admin/extra-keys" />
        <PKpi label="Renewals need staff" value={k.renew} sub="E-sign, visits, reviews, countersign" href="/admin/renewals?filter=staff" />
        <PKpi label="Leases ending ≤ 90 days" value={k.ending90} sub={`Create offers ~${state.policies.renewalLeadDays} days out`} href="/admin/renewals" />
        <PKpi label="Unread feedback" value={k.feedback} sub="New messages" href="/admin/feedback?status=new" />
      </div>

      <div className="grid2">
        <div className="stack">
          <Card title="My tasks" sub={`${T.length} open · sorted by urgency`}>
            {T.length ? (
              <ul className="tasks">
                {T.slice(0, 8).map((t) => {
                  const allowed = t.action ? can(t.action.cap) : true;
                  return (
                    <li key={t.id}>
                      <span className={`ic${t.urgent ? " u" : ""}`}>
                        <Icon name={t.icon} />
                      </span>
                      <span>
                        <Link href={t.href} style={{ textDecoration: "none", fontWeight: 700, display: "block", fontSize: 13.5 }}>
                          {t.title}
                        </Link>
                        <small>
                          {t.urgent ? <span style={{ color: "var(--err)", fontWeight: 700 }}>Urgent · </span> : null}
                          {t.sub}
                        </small>
                      </span>
                      <span>
                        {t.action ? (
                          <button
                            type="button"
                            className={`rc${t.action.kind === "approve-booking" ? " ok" : ""}`}
                            disabled={!allowed}
                            title={capTitle(t.action.cap, allowed)}
                            onClick={() => (t.action!.kind === "approve-booking" ? act("approveBooking", t.action!.id) : act("markKeysReady", t.action!.id))}
                          >
                            {t.action.label}
                          </button>
                        ) : (
                          <Link className="rc" href={t.href}>Open</Link>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <Empty>All caught up.</Empty>
            )}
          </Card>
        </div>
        <div className="stack px">
          <PCard title="Bookings calendar" actions={<Link className="link" href="/admin/bookings?view=calendar">Full calendar</Link>}>
            <BookingCalendar />
          </PCard>
          <PCard title="Recent activity" actions={<Link className="link" href="/admin/audit-log">Audit log</Link>}>
            {feed.length ? (
              <PActivity items={feed.map((a) => ({ id: a.id, action: a.action, actor: a.actor, when: fmtStamp(a.atIso), kind: auditDot(a) }))} />
            ) : (
              <Empty>No recent activity.</Empty>
            )}
          </PCard>
        </div>
      </div>
    </>
  );
}
