"use client";

// Detail drawers for bookings, card payments and key requests (opened with ?open=<id>).

import Link from "next/link";
import { useState } from "react";
import { useAdmin } from "@/components/admin/AdminProvider";
import { Alert, Drawer, Field, Kv, Pill, SyncNote, Timeline, Tone, Who, capTitle } from "@/components/admin/ui";
import {
  addBookingNote,
  addKeyNote,
  approveBooking,
  cancelBooking,
  declineBooking,
  expireCheckout,
  markDisputeReviewed,
  markKeysPickedUp,
  markKeysReady,
  refundKeys,
  refundPayment,
  toggleChecklist,
} from "@/lib/admin/commands";
import * as sel from "@/lib/admin/selectors";
import { residentLabel } from "@/lib/admin/status";
import { daysBetween, fmtDate, fmtHour, fmtStamp } from "@/lib/admin/time";

const CHECKLIST: [string, string][] = [
  ["guests", "Guest list received (48 h before)"],
  ["desk", "Front desk briefed"],
  ["room", "Room checked after event"],
  ["overtime", "Overtime billed if any"],
];

function whoSub(state: ReturnType<typeof useAdmin>["state"], residentId: string) {
  const ctx = sel.residentContext(state, residentId);
  return ctx ? `${ctx.building.name} · ${ctx.unit}` : "";
}

function NoteBox({ onSave }: { onSave: (text: string) => boolean }) {
  const [note, setNote] = useState("");
  return (
    <div>
      <Field label="Internal note">
        <textarea value={note} placeholder="Only staff can see this" onChange={(e) => setNote(e.target.value)} />
      </Field>
      <div className="row end" style={{ marginTop: 8 }}>
        <button className="abtn ghost sm" type="button" disabled={!note.trim()} onClick={() => onSave(note) && setNote("")}>Save note</button>
      </div>
    </div>
  );
}

export function BookingDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { state, can, act, ask } = useAdmin();
  const b = id ? sel.booking(state, id) : undefined;
  const open = !!b;
  if (!b) return <Drawer open={false} onClose={onClose} title="Booking"><span /></Drawer>;
  const sp = sel.space(state, b.spaceId);
  const p = sel.payment(state, b.paymentId);
  const v = sel.bookingVars(state, b);
  const h = sel.holdHoursLeft(state, b.approvalDeadline);
  const conflicts = sel.bookingConflicts(state, b);
  const blocked = sel.blockedFor(state, b);
  const needs = sel.bookingNeedsStaff(b);
  const approve = can("approve");
  const total = b.quote?.totalCents ?? 0;
  const history = state.audit.filter((a) => a.refId === b.id || (p && a.refId === p.id));

  const decline = async () => {
    const reason = await ask({ title: total ? "Decline & release hold" : "Decline request", body: "The resident is notified (simulated) with this reason.", input: { label: "Reason", required: true, placeholder: "e.g. space already reserved" }, confirmLabel: "Decline", tone: "danger" });
    if (reason) act((s, c) => declineBooking(s, c, b.id, reason));
  };
  const cancel = async () => {
    const free = b.quote ? daysBetween(state.todayIso, b.dateIso) >= b.quote.freeCancellationDays : true;
    const reason = await ask({
      title: "Cancel for resident",
      body: b.quote && p?.status === "captured" ? (free ? `More than ${b.quote.freeCancellationDays} days ahead: full refund (simulated).` : `Within ${b.quote.freeCancellationDays} days: the ${sel.money(b.quote.lateCancellationFeeCents)} late-cancellation fee is kept, the rest is refunded (simulated).`) : "The resident is notified (simulated).",
      input: { label: "Reason", required: true },
      confirmLabel: "Cancel booking",
      tone: "danger",
    });
    if (reason) act((s, c) => cancelBooking(s, c, b.id, reason));
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      eyebrow={fmtDate(b.dateIso, { weekday: "long", month: "long", day: "numeric" })}
      title={`${b.id} · ${sp?.name ?? ""}`}
      footer={
        needs ? (
          <>
            <button className="abtn danger" type="button" disabled={!approve} title={capTitle("approve", approve)} onClick={decline}>{total ? "Decline & release" : "Decline"}</button>
            <button className="abtn" type="button" disabled={!approve} title={capTitle("approve", approve)} onClick={() => act((s, c) => approveBooking(s, c, b.id))}>
              {total ? `Approve & charge ${sel.money(total, false)}` : "Approve"}
            </button>
          </>
        ) : b.status === "approved" ? (
          <button className="abtn danger" type="button" disabled={!approve} title={capTitle("approve", approve)} onClick={cancel}>Cancel for resident</button>
        ) : undefined
      }
    >
      <div className="row" style={{ gap: 6 }}>
        <Pill kind="booking" status={b.status} vars={v} />
        <span className="chip">{fmtHour(b.startHour)} – {fmtHour(sel.bookingEnd(b))}</span>
      </div>
      <Link href={`/admin/residents/${b.residentId}`} style={{ textDecoration: "none" }}>
        <Who name={sel.residentName(state, b.residentId)} sub={whoSub(state, b.residentId)} />
      </Link>
      {b.status === "pending_approval" && h != null ? (
        <Alert tone={h <= 48 ? "err" : "warn"} title={h > 0 ? `Card hold expires in ${h} hours` : "The approval window has passed"}>
          {h > 0 ? `Approve to capture ${sel.money(total)}, or decline to release it. If nobody acts, the hold is released automatically (Demo tools → release expired holds).` : "Release the hold (decline) — it can no longer be captured."}
        </Alert>
      ) : null}
      {needs && conflicts.length ? (
        <Alert tone="err" title={`Overlaps ${conflicts.map((c) => c.id).join(", ")}`}>
          {sel.residentName(state, conflicts[0].residentId)} already has {sp?.name} from {fmtHour(conflicts[0].startHour)}. Approval is blocked.
        </Alert>
      ) : null}
      {needs && blocked ? <Alert tone="err" title="Date blocked">{blocked.reason}. Approval is blocked.</Alert> : null}
      {needs && sp && !sp.active ? <Alert tone="err" title="Space disabled">Enable it in Spaces & pricing before approving.</Alert> : null}
      {b.declineReason ? <Alert tone="err" title={b.status === "cancelled" ? "Cancellation reason" : "Decline reason"}>{b.declineReason}</Alert> : null}
      <Kv
        rows={[
          ["Guests", b.guests],
          ["Duration", `${b.durationHours} h${b.quote ? ` · ${sel.money(b.quote.hourlyRateCents, false)}/h (pricing v${b.quote.pricingVersion})` : ""}`],
          ...(b.quote ? ([["Rental", sel.money(b.quote.rentalCents)], ["Cleaning fee", sel.money(b.quote.cleaningCents)]] as [string, string][]) : []),
          ["Total", total ? sel.money(total) : "Free"],
          ...(b.quote ? ([["Cancellation policy", `Free up to ${b.quote.freeCancellationDays} days · then ${sel.money(b.quote.lateCancellationFeeCents, false)} fee`]] as [string, string][]) : []),
          ...(p ? ([["Payment", <Link key="p" className="link" href={`/admin/card-payments?open=${p.id}`}>{p.id}</Link>]] as [string, React.ReactNode][]) : []),
          ...(b.agreement ? ([["Agreement", `${sp?.name} ${b.agreement.version} · accepted ${fmtDate(b.agreement.acceptedIso)}`]] as [string, string][]) : []),
        ]}
      />
      {b.quote && b.status !== "declined" && b.status !== "cancelled" ? (
        <div>
          <p className="lbl">Event checklist</p>
          <div className="checks">
            {CHECKLIST.map(([k, label]) => (
              <label key={k}>
                <input type="checkbox" checked={!!b.checklist[k]} disabled={!approve} onChange={() => act((s, c) => toggleChecklist(s, c, b.id, k), { quiet: true })} />
                {label}
              </label>
            ))}
          </div>
        </div>
      ) : null}
      <SyncNote>{residentLabel("booking", b.status, v)}</SyncNote>
      <div>
        <p className="lbl">History</p>
        <Timeline items={[...history.map((a) => ({ title: <b>{a.action}</b>, sub: `${a.actor} · ${fmtStamp(a.atIso)}${a.change ? ` · ${a.change}` : ""}` })), { title: <b>Request created</b>, sub: `resident:${b.residentId} · ${fmtStamp(b.createdIso)}` }]} />
      </div>
      {b.notes.length ? (
        <div>
          <p className="lbl">Notes</p>
          {b.notes.map((n, i) => <p key={i} className="note">{n}</p>)}
        </div>
      ) : null}
      {approve ? <NoteBox onSave={(t) => act((s, c) => addBookingNote(s, c, b.id, t)).ok} /> : null}
    </Drawer>
  );
}

export function PaymentDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { state, can, act, ask } = useAdmin();
  const p = id ? sel.payment(state, id) : undefined;
  if (!p) return <Drawer open={false} onClose={onClose} title="Payment"><span /></Drawer>;
  const max = sel.refundable(p);
  const isKey = p.purpose === "extra_key";
  const h = sel.holdHoursLeft(state, p.approvalDeadline);

  const refund = async () => {
    const amount = await ask({ title: `Refund ${p.id}`, body: `Up to ${sel.money(max)}. Simulated: no money moves and no provider is called.`, input: { label: "Amount ($)", required: true, initial: (max / 100).toFixed(2) }, confirmLabel: "Continue", tone: "danger" });
    if (!amount) return;
    const reason = await ask({ title: "Refund reason", input: { label: "Reason", required: true }, confirmLabel: "Refund (simulated)", tone: "danger" });
    if (reason) act((s, c) => refundPayment(s, c, p.id, Math.round(Number(amount) * 100), reason));
  };
  const reviewed = async () => {
    const note = await ask({ title: "Mark dispute as reviewed", input: { label: "Review note", required: true, multiline: true }, confirmLabel: "Mark reviewed" });
    if (note) act((s, c) => markDisputeReviewed(s, c, p.id, note));
  };

  return (
    <Drawer
      open
      onClose={onClose}
      eyebrow={p.id}
      title={`${isKey ? "Extra key" : "Space booking"} · ${p.requestId}`}
      footer={
        <>
          {p.status === "authorized" ? (
            <>
              <Link className="abtn ghost" href={`/admin/bookings?open=${p.requestId}`}>Review booking</Link>
            </>
          ) : null}
          {max ? <button className="abtn danger" type="button" disabled={!can("refund")} title={capTitle("refund", can("refund"))} onClick={refund}>Refund</button> : null}
          {p.status === "pending_payment" ? <button className="abtn ghost" type="button" disabled={!can("edit")} title={capTitle("edit", can("edit"))} onClick={() => act((s, c) => expireCheckout(s, c, p.id))}>Expire checkout</button> : null}
          {p.needsReview ? <button className="abtn ghost" type="button" disabled={!can("refund")} title={capTitle("refund", can("refund"))} onClick={reviewed}>Mark reviewed</button> : null}
        </>
      }
    >
      <div className="row" style={{ gap: 6 }}>
        <Pill kind="payment" status={p.status} />
        {p.needsReview ? <Tone tone="err">Dispute · needs review</Tone> : null}
      </div>
      <Alert tone="info" title="Simulated payment">Fictional data. The panel never reads payment-provider keys, never calls a gateway and is independent of PAYMENTS_MODE.</Alert>
      <Who name={sel.residentName(state, p.residentId)} sub={whoSub(state, p.residentId)} />
      <Kv
        rows={[
          ...p.lineItems.map((li) => [li.label, sel.money(li.amountCents)] as [string, string]),
          ["Amount", sel.money(p.amountCents)],
          ["Refunded", sel.money(p.refundedCents)],
          ["Card", p.cardLabel ?? "—"],
          ["Created", fmtDate(p.createdIso)],
          ...(p.approvalDeadline && p.status === "authorized" ? ([["Approval deadline", `${fmtStamp(p.approvalDeadline)} · ${h} h left`]] as [string, string][]) : []),
          ["Request", <Link key="r" className="link" href={isKey ? `/admin/extra-keys?open=${p.requestId}` : `/admin/bookings?open=${p.requestId}`}>{p.requestId}</Link>],
        ]}
      />
      <div>
        <p className="lbl">Provider events (simulated)</p>
        <Timeline items={[...p.events].reverse().map((e) => ({ title: <b>{e.label}</b>, sub: `${e.ref} · ${fmtStamp(e.atIso)}` }))} />
      </div>
    </Drawer>
  );
}

export function KeyDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { state, can, act, ask } = useAdmin();
  const k = id ? sel.keyRequest(state, id) : undefined;
  if (!k) return <Drawer open={false} onClose={onClose} title="Key request"><span /></Drawer>;
  const due = sel.keySlaDue(state, k);
  const urgent = sel.keyUrgent(state, k);
  const household = sel.household(state, sel.residentContext(state, k.residentId)?.lease.id ?? "");
  const keys = can("keys");

  const pickedUp = async () => {
    const who = await ask({ title: "Mark picked up", body: `Only people on the lease can pick up keys: ${household.map((x) => x.fullName).join(", ")}.`, input: { label: "Picked up by", required: true, initial: sel.residentName(state, k.residentId) }, confirmLabel: "Mark picked up" });
    if (who) act((s, c) => markKeysPickedUp(s, c, k.id, who));
  };
  const refund = async () => {
    const reason = await ask({ title: `Refund ${k.id}`, body: `Full refund of ${sel.money(k.totalCents)} (simulated).`, input: { label: "Reason", required: true }, confirmLabel: "Refund (simulated)", tone: "danger" });
    if (reason) act((s, c) => refundKeys(s, c, k.id, reason));
  };

  return (
    <Drawer
      open
      onClose={onClose}
      eyebrow={`${k.quantity} × ${k.keyType}`}
      title={`${k.id} · ${sel.money(k.totalCents)}`}
      footer={
        <>
          {k.status === "paid_pending_pickup" || k.status === "ready_for_pickup" ? (
            <button className="abtn danger" type="button" disabled={!can("refund")} title={capTitle("refund", can("refund"))} onClick={refund}>Refund</button>
          ) : null}
          {k.status === "paid_pending_pickup" ? <button className="abtn" type="button" disabled={!keys} title={capTitle("keys", keys)} onClick={() => act((s, c) => markKeysReady(s, c, k.id))}>Mark ready for pickup</button> : null}
          {k.status === "ready_for_pickup" ? <button className="abtn" type="button" disabled={!keys} title={capTitle("keys", keys)} onClick={pickedUp}>Mark picked up</button> : null}
        </>
      }
    >
      <Pill kind="key" status={k.status} />
      <Link href={`/admin/residents/${k.residentId}`} style={{ textDecoration: "none" }}>
        <Who name={sel.residentName(state, k.residentId)} sub={whoSub(state, k.residentId)} />
      </Link>
      {urgent ? <Alert tone="err" title="Pickup SLA reached">Due {fmtDate(due!)} ({state.policies.keySlaBusinessDays} business days after payment).</Alert> : null}
      <Kv
        rows={[
          ["Requested", fmtDate(k.requestedIso)],
          ["Paid", k.paidIso ? fmtDate(k.paidIso) : "Not paid"],
          ["SLA due", due ? `${fmtDate(due)} · ${state.policies.keySlaBusinessDays} business days` : "—"],
          ["Unit price", sel.money(k.unitPriceCents)],
          ...(k.paymentId && can("money") ? ([["Payment", <Link key="p" className="link" href={`/admin/card-payments?open=${k.paymentId}`}>{k.paymentId}</Link>]] as [string, React.ReactNode][]) : []),
          ...(k.pickedUpBy ? ([["Picked up by", k.pickedUpBy]] as [string, string][]) : []),
        ]}
      />
      <SyncNote>{residentLabel("key", k.status)}{k.status === "ready_for_pickup" || k.status === "picked_up" ? " (the current resident portal still shows “Paid” until it adds pickup steps)" : ""}</SyncNote>
      {k.notes.length ? <div><p className="lbl">Notes</p>{k.notes.map((n, i) => <p key={i} className="note">{n}</p>)}</div> : null}
      {keys ? <NoteBox onSave={(t) => act((s, c) => addKeyNote(s, c, k.id, t)).ok} /> : null}
    </Drawer>
  );
}
