"use client";

import Link from "next/link";
import { useAdmin } from "@/components/admin/AdminProvider";
import { Icon } from "@/components/admin/icons";
import { Card, Empty, Kpi, PageHead, capTitle } from "@/components/admin/ui";
import { approveBooking, markKeysReady } from "@/lib/admin/commands";
import * as sel from "@/lib/admin/selectors";
import { statusDef } from "@/lib/admin/status";
import { fmtDate, fmtHour, fmtLongDay, fmtStamp } from "@/lib/admin/time";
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
  const hist = sel.rentHistory(state, scope);
  const max = Math.max(1, ...hist.map((h) => h.expected));
  const week = sel.week(state, scope);
  const where = scope.selected === "all" ? "across your buildings" : `at ${sel.building(state, scope.selected)?.name ?? ""}`;
  const feed = state.audit.filter((a) => auditInScope(state, scope, a)).slice(0, 7);
  const money = can("money");

  return (
    <>
      <PageHead eyebrow={fmtLongDay(state.todayIso)} title={`Good morning, ${profile.name.split(" ")[0]}.`} lead={`Here is what needs attention ${where} today.`}>
        {can("publish") ? <Link className="abtn ghost sm" href="/admin/announcements/new">New announcement</Link> : null}
        <Link className="abtn sm" href="/admin/bookings">Review bookings</Link>
      </PageHead>

      <div className="kpis">
        <Kpi tone="dark" label="Occupancy" value={`${k.occupancy.pct}%`} sub={`${k.occupancy.leased} of ${k.occupancy.units} sample units leased`} href="/admin/buildings" meter={k.occupancy.pct} />
        {money ? (
          <Kpi label={`Rent collected · ${fmtDate(state.todayIso, { month: "short" })}`} value={`${k.rentPct}%`} sub={`${sel.money(k.rent.collected, false)} of ${sel.money(k.rent.expected, false)}`} href="/admin/rent-ledger" meter={k.rentPct} />
        ) : null}
        {money ? (
          <Kpi tone={k.overdue ? "alert" : undefined} label="Overdue rent" value={k.overdue} sub={`Leases past the ${state.policies.lateFeeGraceDays}-day grace period`} href="/admin/rent-ledger?status=overdue" />
        ) : null}
        <Kpi label="Bookings to approve" value={k.bookings} sub="Holds and free-space requests" href="/admin/bookings?status=needs" />
        <Kpi tone={k.holds48 ? "alert" : undefined} label="Holds expiring < 48 h" value={k.holds48} sub="Approve or release before expiry" href="/admin/bookings?status=needs" />
        <Kpi label="Keys to prepare" value={k.keys} sub={`Paid · pickup SLA ${state.policies.keySlaBusinessDays} business days`} href="/admin/extra-keys" />
        <Kpi label="Renewals need staff" value={k.renew} sub="E-sign, visits, reviews, countersign" href="/admin/renewals?filter=staff" />
        <Kpi label="Leases ending ≤ 90 days" value={k.ending90} sub={`Create offers ~${state.policies.renewalLeadDays} days out`} href="/admin/renewals" />
        <Kpi label="Unread feedback" value={k.feedback} sub="New messages" href="/admin/feedback?status=new" />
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
                            onClick={() => act((s, c) => (t.action!.kind === "approve-booking" ? approveBooking(s, c, t.action!.id) : markKeysReady(s, c, t.action!.id)))}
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
          {money ? (
            <Card
              title="Rent collection"
              actions={
                <span className="legend">
                  <span><i />Collected</span>
                  <span><i className="e" />Expected</span>
                </span>
              }
            >
              <div className="chart" role="img" aria-label="Rent collected versus expected, last six months">
                {hist.map((h) => (
                  <div className="bar" key={h.period}>
                    <i style={{ height: `${(h.expected / max) * 100}%` }} />
                    <i className="c" style={{ height: `${(h.collected / max) * 100}%` }} />
                    <span>{h.expected ? Math.round((h.collected / h.expected) * 100) : 0}%</span>
                  </div>
                ))}
              </div>
              <div className="chart-x">
                {hist.map((h) => (
                  <span key={h.period}>
                    {h.label}
                    {h.toDate ? " (to date)" : ""}
                  </span>
                ))}
              </div>
            </Card>
          ) : null}
        </div>
        <div className="stack">
          <Card title="Next 7 days" actions={<Link className="link" href="/admin/bookings?view=calendar">Calendar</Link>}>
            <div className="days">
              {week.map((d) => (
                <div className="day" key={d.iso}>
                  <div className="dt">
                    <small>{fmtDate(d.iso, { weekday: "short" })}</small>
                    <b>{Number(d.iso.slice(8))}</b>
                  </div>
                  <div>
                    {d.items.length ? (
                      d.items.map((b) => (
                        <Link key={b.id} className={`ev ${statusDef("booking", b.status).t}`} href={`/admin/bookings?open=${b.id}`} style={{ textDecoration: "none" }}>
                          <span>
                            <b>{sel.space(state, b.spaceId)?.name}</b> · {fmtHour(b.startHour)}–{fmtHour(sel.bookingEnd(b))}
                          </span>
                          <span className="muted">{sel.residentName(state, b.residentId).split(" ")[0]}</span>
                        </Link>
                      ))
                    ) : (
                      <span className="muted" style={{ fontSize: 12.5 }}>No bookings</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Card>
          <Card title="Recent activity" actions={<Link className="link" href="/admin/audit-log">Audit log</Link>}>
            <ul className="feed">
              {feed.map((a) => (
                <li key={a.id}>
                  <span className={`d ${auditDot(a)}`} />
                  <span>
                    {a.action} <span className="muted">· {a.actor}</span>
                  </span>
                  <small>{fmtStamp(a.atIso)}</small>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
