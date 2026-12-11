"use client";

import type { OfferInput } from "@/lib/admin/commands";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { InputNumber } from "primereact/inputnumber";
import { InputSwitch } from "primereact/inputswitch";
import { useAdmin } from "@/components/admin/AdminProvider";
import { RenewalDetailView as RenewalDetail } from "@/components/admin/views/RenewalDetail";
import { RenewalsView as RenewalsBoard } from "@/components/admin/views/RenewalsBoard";
import { Alert, Drawer, Field, Who } from "@/components/admin/ui";
import * as sel from "@/lib/admin/selectors";
import { addDays, fmtDate } from "@/lib/admin/time";

/* ---------------- list (pipeline + table) ---------------- */

// PrimeReact redesign lives in RenewalsBoard.tsx; the drawer is passed in to avoid a circular import.
export function RenewalsView() {
  return <RenewalsBoard OfferDrawer={OfferDrawer} />;
}

/* ---------------- offer form ---------------- */

export function OfferDrawer({ renewalId, onClose, edit }: { renewalId: string | null; onClose: () => void; edit?: boolean }) {
  return renewalId ? <OfferForm key={renewalId} renewalId={renewalId} onClose={onClose} edit={edit} /> : <Drawer open={false} onClose={onClose} title="Offer"><span /></Drawer>;
}

function OfferForm({ renewalId, onClose, edit }: { renewalId: string; onClose: () => void; edit?: boolean }) {
  const { state, act } = useAdmin();
  const router = useRouter();
  const r = sel.renewal(state, renewalId);
  const cur = r?.offer.currentRentCents ?? 0;
  const opt = (t: 12 | 24) => r?.offer.options.find((o) => o.termMonths === t);
  const [f, setF] = useState({
    use12: edit ? !!opt(12) : true,
    rent12: ((opt(12)?.monthlyRentCents ?? Math.round(cur * 1.03)) / 100).toFixed(0),
    use24: edit ? !!opt(24) : true,
    rent24: ((opt(24)?.monthlyRentCents ?? Math.round(cur * 1.05)) / 100).toFixed(0),
    respondBy: edit && r?.offer.respondByIso ? r.offer.respondByIso : addDays(state.todayIso, 30),
    signBy: edit && r?.offer.signByIso ? r.offer.signByIso : addDays(state.todayIso, 60),
  });
  if (!r) return null;
  const l = sel.lease(state, r.leaseId)!;
  const input: OfferInput = {
    options: [...(f.use12 ? [{ termMonths: 12 as const, rentCents: Math.round(Number(f.rent12) * 100) }] : []), ...(f.use24 ? [{ termMonths: 24 as const, rentCents: Math.round(Number(f.rent24) * 100) }] : [])],
    respondByIso: f.respondBy,
    signByIso: f.signBy,
  };
  const save = async () => {
    if (edit) {
      if ((await act("editRenewalOffer", renewalId, input)).ok) onClose();
      return;
    }
    const res = await act("createRenewalOffer", renewalId, input);
    if (res.ok) {
      onClose();
      if (res.value) router.push(`/admin/renewals/${res.value}`);
    }
  };
  return (
    <Drawer
      open
      onClose={onClose}
      eyebrow={`${sel.building(state, l.buildingId)?.name} · Unit ${sel.unitLabel(l)}`}
      title={edit ? `Edit offer ${r.id}` : r.offer.stage === "declined" ? "Re-open renewal offer" : "Create renewal offer"}
      footer={<><button className="abtn ghost sm" type="button" onClick={onClose}>Cancel</button><button className="abtn sm" type="button" onClick={save}>{edit ? "Save offer" : "Send offer"}</button></>}
    >
      <Who name={sel.residentName(state, r.residentId)} sub={`Current rent ${sel.money(cur)} · lease ends ${fmtDate(r.offer.currentEndIso)}`} />
      <div className={`rn-term${f.use12 ? " is-on" : ""}`}>
        <label className="rn-term-head">
          <InputSwitch checked={f.use12} onChange={(e) => setF({ ...f, use12: !!e.value })} aria-label="Offer a 12-month term" />
          <span>
            <b>12-month term</b>
            <small>{f.use12 ? "Included in the offer" : "Not offered"}</small>
          </span>
        </label>
        {f.use12 ? (
          <Field label="Monthly rent">
            <InputNumber value={Number(f.rent12) || null} onValueChange={(e) => setF({ ...f, rent12: String(e.value ?? "") })} mode="currency" currency="USD" locale="en-US" maxFractionDigits={0} min={0} inputClassName="rn-money-input" />
          </Field>
        ) : null}
      </div>
      <div className={`rn-term${f.use24 ? " is-on" : ""}`}>
        <label className="rn-term-head">
          <InputSwitch checked={f.use24} onChange={(e) => setF({ ...f, use24: !!e.value })} aria-label="Offer a 24-month term" />
          <span>
            <b>24-month term</b>
            <small>{f.use24 ? "Included in the offer" : "Not offered"}</small>
          </span>
        </label>
        {f.use24 ? (
          <Field label="Monthly rent">
            <InputNumber value={Number(f.rent24) || null} onValueChange={(e) => setF({ ...f, rent24: String(e.value ?? "") })} mode="currency" currency="USD" locale="en-US" maxFractionDigits={0} min={0} inputClassName="rn-money-input" />
          </Field>
        ) : null}
      </div>
      <div className="fgrid">
        <Field label="Respond by"><input type="date" value={f.respondBy} min={state.todayIso} onChange={(e) => setF({ ...f, respondBy: e.target.value })} /></Field>
        <Field label="Sign by"><input type="date" value={f.signBy} min={f.respondBy} onChange={(e) => setF({ ...f, signBy: e.target.value })} /></Field>
      </div>
      <Alert tone="info">Terms start the day after the current lease ends. The resident is notified through the Outbox (simulated). Rent amounts are demo suggestions (+3% / +5%); TODO(client): real pricing rules.</Alert>
    </Drawer>
  );
}

/* ---------------- detail ---------------- */

// PrimeReact redesign lives in RenewalDetail.tsx; the drawer is passed in to avoid a circular import.
export function RenewalDetailView({ renewalId }: { renewalId: string }) {
  return <RenewalDetail renewalId={renewalId} OfferDrawer={OfferDrawer} />;
}
