"use client";

import { useAdmin } from "@/components/admin/AdminProvider";
import { BookingDrawer, KeyDrawer, PaymentDrawer } from "@/components/admin/drawers";
import { useQuery } from "@/components/admin/hooks";
import { Icon } from "@/components/admin/icons";
import { PageHead, Pill, Seg, Tone, Who, capTitle } from "@/components/admin/ui";
import { approveBooking, declineBooking, releaseExpiredHolds } from "@/lib/admin/commands";
import { downloadText, toCsv } from "@/lib/admin/files";
import * as sel from "@/lib/admin/selectors";
import { statusDef } from "@/lib/admin/status";
import { addDays, fmtDate, fmtHour, fmtShort, nowLocal, weekday } from "@/lib/admin/time";
import type { AdminKeyStatus } from "@/lib/admin/types";

function sub(state: ReturnType<typeof useAdmin>["state"], residentId: string) {
  const ctx = sel.residentContext(state, residentId);
  return ctx ? `${ctx.building.name} · ${ctx.unit}` : "";
}

/* ---------------- card payments ---------------- */

export function CardPaymentsView() {
  const { state, scope } = useAdmin();
  const q = useQuery();
  const f = q.get("filter");
  const rows = state.payments
    .filter((p) => sel.inScope(scope, p.buildingId))
    .filter((p) => !f || (f === "review" ? p.needsReview : p.purpose === f))
    .sort((a, b) => b.createdIso.localeCompare(a.createdIso) || b.id.localeCompare(a.id));
  const exportCsv = () =>
    downloadText(
      `card-payments-demo-${state.todayIso}.csv`,
      toCsv(["id", "date", "resident", "purpose", "request", "amount", "refunded", "status", "card"], rows.map((p) => [p.id, p.createdIso, sel.residentName(state, p.residentId), p.purpose, p.requestId, (p.amountCents / 100).toFixed(2), (p.refundedCents / 100).toFixed(2), p.status, p.cardLabel]))
    );
  return (
    <>
      <PageHead eyebrow="Money" title="Card payments" lead="Extra keys and space bookings paid by card. Fictional, simulated records: holds are captured on approval or released on decline, and no provider is called.">
        <button className="abtn ghost sm" type="button" onClick={exportCsv}><Icon name="down" />Export CSV</button>
      </PageHead>
      <div className="filters">
        <Seg label="Filter" value={f} onChange={(v) => q.set({ filter: v })} options={[{ value: "", label: "All" }, { value: "extra_key", label: "Extra keys" }, { value: "space_booking", label: "Bookings" }, { value: "review", label: "Needs review" }]} />
      </div>
      <section className="card p0">
        <div className="tw">
          <table className="tbl">
            <thead>
              <tr><th>Date</th><th>Payment</th><th>Resident</th><th>Purpose</th><th className="num">Amount</th><th className="num">Refunded</th><th>Status</th><th>Card</th><th>Hold expires</th></tr>
            </thead>
            <tbody>
              {rows.map((p) => {
                const h = p.status === "authorized" ? sel.holdHoursLeft(state, p.approvalDeadline) : null;
                return (
                  <tr key={p.id} className="click" tabIndex={0} onClick={() => q.set({ open: p.id })} onKeyDown={(e) => e.key === "Enter" && q.set({ open: p.id })}>
                    <td>{fmtShort(p.createdIso)}</td>
                    <td><b>{p.id}</b>{p.needsReview ? <> <Tone tone="err">Dispute</Tone></> : null}</td>
                    <td><Who name={sel.residentName(state, p.residentId)} sub={sub(state, p.residentId)} /></td>
                    <td>{p.purpose === "extra_key" ? "Extra key" : "Space booking"} · <span className="muted">{p.requestId}</span></td>
                    <td className="num">{sel.money(p.amountCents)}</td>
                    <td className="num">{p.refundedCents ? sel.money(p.refundedCents) : "—"}</td>
                    <td><Pill kind="payment" status={p.status} /></td>
                    <td className="muted">{p.cardLabel ?? "—"}</td>
                    <td>{h != null ? <b style={{ color: h <= 48 ? "var(--err)" : "inherit" }}>{h > 0 ? `${h} h` : "expired"}</b> : "—"}</td>
                  </tr>
                );
              })}
              {!rows.length ? <tr><td colSpan={9}><div className="empty">No payments.</div></td></tr> : null}
            </tbody>
          </table>
        </div>
      </section>
      <PaymentDrawer id={q.get("open") || null} onClose={() => q.set({ open: null })} />
    </>
  );
}

/* ---------------- bookings ---------------- */

export function BookingsView() {
  const { state, scope, can, act, ask } = useAdmin();
  const q = useQuery();
  const mode = q.get("view", "list");
  const spaceF = q.get("space");
  const statusF = q.get("status");
  const approve = can("approve");
  const spaces = state.spaces.filter((s) => sel.inScope(scope, s.buildingId));
  const rows = state.bookings
    .filter((b) => sel.inScope(scope, b.buildingId))
    .filter((b) => !spaceF || b.spaceId === spaceF)
    .filter((b) => !statusF || (statusF === "needs" ? sel.bookingNeedsStaff(b) : b.status === statusF))
    .sort((a, b) => Number(sel.bookingNeedsStaff(b)) - Number(sel.bookingNeedsStaff(a)) || a.dateIso.localeCompare(b.dateIso));
  const waiting = rows.filter(sel.bookingNeedsStaff).length;
  const expired = state.bookings.filter((b) => sel.inScope(scope, b.buildingId) && b.status === "pending_approval" && b.approvalDeadline && b.approvalDeadline < nowLocal(state.todayIso)).length;
  // Week starts on the Monday of the selected week.
  const base = q.get("week") || state.todayIso;
  const monday = addDays(base, -((weekday(base) + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));

  const decline = async (id: string, paid: boolean) => {
    const reason = await ask({ title: paid ? "Decline & release hold" : "Decline request", input: { label: "Reason", required: true }, confirmLabel: "Decline", tone: "danger" });
    if (reason) act((s, c) => declineBooking(s, c, id, reason));
  };

  return (
    <>
      <PageHead eyebrow="Operations" title="Space bookings" lead="Approve or decline requests from Book a space. Lounge bookings hold the card until you decide (simulated).">
        <Seg label="View" value={mode} onChange={(v) => q.set({ view: v === "list" ? null : v })} options={[{ value: "list", label: "List" }, { value: "calendar", label: "Calendar" }]} />
      </PageHead>
      <div className="filters">
        <select aria-label="Space" value={spaceF} onChange={(e) => q.set({ space: e.target.value })}>
          <option value="">All spaces</option>
          {spaces.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select aria-label="Status" value={statusF} onChange={(e) => q.set({ status: e.target.value })}>
          <option value="">All statuses</option>
          <option value="needs">Waiting for staff</option>
          {Object.keys({ requested: 1, pending_approval: 1, approved: 1, declined: 1, cancelled: 1, payment_not_completed: 1 }).map((s) => <option key={s} value={s}>{statusDef("booking", s).a.replace(/\{\w+\}| · approve by/g, "")}</option>)}
        </select>
        <span className="muted" style={{ fontSize: 12.5 }}>{waiting} waiting for staff</span>
        {expired ? (
          <button className="rc no" type="button" disabled={!approve} title={capTitle("approve", approve)} onClick={() => act((s, c) => releaseExpiredHolds(s, c))}>
            Release {expired} expired hold{expired === 1 ? "" : "s"}
          </button>
        ) : null}
      </div>
      {mode === "calendar" ? (
        <div className="card" style={{ padding: 12 }}>
          <div className="chead" style={{ margin: "4px 6px 12px" }}>
            <div className="row">
              <button className="rc" type="button" aria-label="Previous week" onClick={() => q.set({ week: addDays(monday, -7) })}>‹</button>
              <h2>Week of {fmtShort(days[0])} – {fmtDate(days[6])}</h2>
              <button className="rc" type="button" aria-label="Next week" onClick={() => q.set({ week: addDays(monday, 7) })}>›</button>
            </div>
            <span className="legend">
              <span><i style={{ background: "var(--brass)" }} />Awaiting approval</span>
              <span><i style={{ background: "var(--ok)" }} />Approved</span>
              <span><i />Requested</span>
            </span>
          </div>
          <div className="tw">
            <div className="wk">
              <div className="h">Space</div>
              {days.map((d) => <div key={d} className={`h${d === state.todayIso ? " today" : ""}`}>{fmtDate(d, { weekday: "short", day: "numeric" })}</div>)}
              {spaces.filter((s) => !spaceF || s.id === spaceF).map((s) => (
                <div key={s.id} style={{ display: "contents" }}>
                  <div className="sp">{s.name}<small>{fmtHour(s.openHour)} – {s.closeHour === 24 ? "24 h" : fmtHour(s.closeHour)}</small></div>
                  {days.map((d) => {
                    const blockedDay = s.blocked.find((x) => x.dateIso === d);
                    return (
                      <div key={d}>
                        {blockedDay ? <span className="blk t-neutral" style={{ textDecoration: "none" }}>Blocked · {blockedDay.reason}</span> : null}
                        {state.bookings
                          .filter((b) => sel.inScope(scope, b.buildingId) && b.spaceId === s.id && b.dateIso === d)
                          .filter((b) => !statusF || (statusF === "needs" ? sel.bookingNeedsStaff(b) : b.status === statusF))
                          .sort((a, b) => a.startHour - b.startHour)
                          .map((b) => (
                            <button key={b.id} type="button" className={`blk t-${statusDef("booking", b.status).t}`} onClick={() => q.set({ open: b.id })}>
                              <b>{fmtHour(b.startHour)}–{fmtHour(sel.bookingEnd(b))}</b>
                              {sel.residentName(state, b.residentId)}
                            </button>
                          ))}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <section className="card p0">
          <div className="tw">
            <table className="tbl">
              <thead>
                <tr><th>Event</th><th>Space</th><th>Resident</th><th>Guests</th><th className="num">Total</th><th>Status</th><th>Approve by</th><th>Agreement</th><th /></tr>
              </thead>
              <tbody>
                {rows.map((b) => {
                  const h = b.status === "pending_approval" ? sel.holdHoursLeft(state, b.approvalDeadline) : null;
                  const total = b.quote?.totalCents ?? 0;
                  return (
                    <tr key={b.id} className="click" tabIndex={0} onClick={() => q.set({ open: b.id })} onKeyDown={(e) => e.key === "Enter" && q.set({ open: b.id })}>
                      <td><b>{fmtDate(b.dateIso, { weekday: "short", month: "short", day: "numeric" })}</b><br /><small className="muted">{fmtHour(b.startHour)} – {fmtHour(sel.bookingEnd(b))} · {b.durationHours} h</small></td>
                      <td>{sel.space(state, b.spaceId)?.name}</td>
                      <td><Who name={sel.residentName(state, b.residentId)} sub={sub(state, b.residentId)} /></td>
                      <td>{b.guests}</td>
                      <td className="num">{total ? sel.money(total) : "Free"}</td>
                      <td><Pill kind="booking" status={b.status} vars={sel.bookingVars(state, b)} /></td>
                      <td>{h != null ? <b style={{ color: h <= 48 ? "var(--err)" : "inherit" }}>{h > 0 ? `${h} h left` : "expired"}</b> : "—"}</td>
                      <td className="muted" style={{ fontSize: 12.5 }}>{b.agreement ? `${b.agreement.version} · ${fmtShort(b.agreement.acceptedIso)}` : "—"}</td>
                      <td className="num" onClick={(e) => e.stopPropagation()}>
                        {sel.bookingNeedsStaff(b) ? (
                          <span className="row" style={{ gap: 6, flexWrap: "nowrap", justifyContent: "flex-end" }}>
                            <button className="rc ok" type="button" disabled={!approve} title={capTitle("approve", approve)} onClick={() => act((s, c) => approveBooking(s, c, b.id))}>{total ? "Approve & charge" : "Approve"}</button>
                            <button className="rc no" type="button" disabled={!approve} title={capTitle("approve", approve)} onClick={() => decline(b.id, !!total)}>Decline</button>
                          </span>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
                {!rows.length ? <tr><td colSpan={9}><div className="empty">No bookings match.</div></td></tr> : null}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <BookingDrawer id={q.get("open") || null} onClose={() => q.set({ open: null })} />
    </>
  );
}

/* ---------------- extra keys ---------------- */

const KEY_COLS: [string, AdminKeyStatus[]][] = [
  ["Awaiting payment", ["pending_payment"]],
  ["To prepare", ["paid_pending_pickup"]],
  ["Ready for pickup", ["ready_for_pickup"]],
  ["Picked up", ["picked_up"]],
  ["Not completed / Refunded", ["payment_not_completed", "refunded"]],
];

export function ExtraKeysView() {
  const { state, scope } = useAdmin();
  const q = useQuery();
  const ks = state.keys.filter((k) => sel.inScope(scope, k.buildingId));
  return (
    <>
      <PageHead eyebrow="Operations" title="Extra keys" lead={`Prepare and hand over keys paid in Extra key. Pickup SLA: ${state.policies.keySlaBusinessDays} business days after payment (weekends skipped, holidays not modelled).`} />
      <div className="kb">
        {KEY_COLS.map(([label, sts]) => {
          const items = ks.filter((k) => sts.includes(k.status));
          return (
            <div className="col" key={label}>
              <h3>{label}<span className="n">{items.length}</span></h3>
              {items.map((k) => {
                const urgent = sel.keyUrgent(state, k);
                const due = sel.keySlaDue(state, k);
                return (
                  <button key={k.id} className={`kc${k.status === "paid_pending_pickup" ? " act" : ""}`} type="button" onClick={() => q.set({ open: k.id })}>
                    <span className="row" style={{ justifyContent: "space-between" }}>
                      <b>{k.quantity} × {k.keyType}</b>
                      <Pill kind="key" status={k.status} />
                    </span>
                    <small>{sel.residentName(state, k.residentId)} · {sub(state, k.residentId)}</small>
                    <span className="ft">
                      <span>{k.id} · {sel.money(k.totalCents)}</span>
                      <span style={urgent ? { color: "var(--err)", fontWeight: 700 } : undefined}>
                        {k.status === "picked_up" ? `by ${k.pickedUpBy}` : k.status === "paid_pending_pickup" && due ? `due ${fmtShort(due)}` : sel.daysAgo(state, k.requestedIso)}
                      </span>
                    </span>
                  </button>
                );
              })}
              {!items.length ? <span className="muted" style={{ fontSize: 12.5, padding: 6 }}>Empty</span> : null}
            </div>
          );
        })}
      </div>
      <KeyDrawer id={q.get("open") || null} onClose={() => q.set({ open: null })} />
    </>
  );
}
