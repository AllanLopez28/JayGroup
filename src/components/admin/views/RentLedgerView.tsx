"use client";

import Link from "next/link";
import { useState } from "react";
import { useAdmin } from "@/components/admin/AdminProvider";
import { useQuery } from "@/components/admin/hooks";
import { Icon } from "@/components/admin/icons";
import { Alert, Drawer, Field, Kv, PageHead, Pill, Seg, Who, capTitle } from "@/components/admin/ui";
import { recordRentPayment, runLateFeeCheck, sendRentReminder, waiveLateFee } from "@/lib/admin/commands";
import { downloadText, toCsv } from "@/lib/admin/files";
import * as sel from "@/lib/admin/selectors";
import { fmtPeriod, fmtShort } from "@/lib/admin/time";
import type { RentMethod } from "@/lib/admin/types";

export function RentLedgerView() {
  const { state, scope, can, act, ask } = useAdmin();
  const q = useQuery();
  const [paying, setPaying] = useState<string | null>(null);
  const periods = sel.ledgerPeriods(state);
  const period = periods.includes(q.get("period")) ? q.get("period") : sel.currentPeriod(state);
  const filter = q.get("status") as sel.RentFilter;
  const rows = sel.ledgerRows(state, scope, period, filter);
  const t = sel.ledgerTotals(state, scope, period);
  const pct = t.expected ? Math.round((t.collected / t.expected) * 100) : 0;
  const edit = can("edit");
  const fee = state.policies.lateFeeCents;

  const exportCsv = () => {
    const data = sel.ledgerRows(state, scope, period, "").map((c) => {
      const l = sel.lease(state, c.leaseId)!;
      const r = sel.primaryOf(state, l.id);
      return [period, sel.building(state, l.buildingId)?.name, sel.unitLabel(l), r?.fullName, l.accountNumber, (c.rentCents / 100).toFixed(2), (c.lateFeeCents / 100).toFixed(2), (sel.chargePaid(c) / 100).toFixed(2), sel.chargeStatus(state, c), (sel.chargeOutstanding(c) / 100).toFixed(2)];
    });
    downloadText(`rent-ledger-${period}-demo.csv`, toCsv(["period", "building", "unit", "resident", "account", "rent", "late_fee", "paid", "status", "balance"], data));
  };

  const waive = async (chargeId: string) => {
    const reason = await ask({ title: "Waive late fee", body: "The fee is removed from this charge. The reason is kept in the audit log.", input: { label: "Reason", required: true, placeholder: "e.g. bank delay confirmed" }, confirmLabel: "Waive fee", tone: "danger" });
    if (reason) act((s, c) => waiveLateFee(s, c, chargeId, reason));
  };

  return (
    <>
      <PageHead eyebrow="Money" title="Rent ledger" lead="Monthly rent expected, collected and overdue. Demo mirror only: rent is not collected here and no money moves.">
        <select className="rc" aria-label="Month" style={{ minHeight: 42 }} value={period} onChange={(e) => q.set({ period: e.target.value })}>
          {periods.map((p) => <option key={p} value={p}>{fmtPeriod(p)}</option>)}
        </select>
        <button className="abtn ghost sm" type="button" onClick={exportCsv}><Icon name="down" />Export CSV</button>
        <button className="abtn ghost sm" type="button" disabled={!edit} title={capTitle("edit", edit)} onClick={() => act((s, c) => runLateFeeCheck(s, c))}>Run late-fee check</button>
      </PageHead>
      <div className="kpis">
        <div className="kpi dark"><span className="k">Expected</span><span className="v">{sel.money(t.expected, false)}</span><span className="s">{t.count} leases · incl. late fees</span></div>
        <div className="kpi"><span className="k">Collected</span><span className="v">{sel.money(t.collected, false)}</span><span className="meter"><i style={{ width: `${pct}%` }} /></span><span className="s">{pct}% of expected</span></div>
        <div className={`kpi${t.outstanding ? " alert" : ""}`}><span className="k">Outstanding</span><span className="v">{sel.money(t.outstanding, false)}</span><span className="s">{t.openCount} lease{t.openCount === 1 ? "" : "s"}</span></div>
        <div className="kpi"><span className="k">Late fee rule</span><span className="v">{sel.money(fee, false)}</span><span className="s">After day {state.policies.lateFeeGraceDays} · demo policy (TODO confirm)</span></div>
      </div>
      <div className="filters">
        <Seg
          label="Status"
          value={filter}
          onChange={(v) => q.set({ status: v })}
          options={[{ value: "", label: "All" }, { value: "paid", label: "Paid" }, { value: "partial", label: "Partial" }, { value: "due", label: "Due" }, { value: "overdue", label: "Overdue" }]}
        />
      </div>
      <section className="card p0">
        <div className="tw">
          <table className="tbl">
            <thead>
              <tr><th>Resident</th><th className="num">Rent</th><th className="num">Late fee</th><th className="num">Paid</th><th>Paid on</th><th>Method</th><th>Status</th><th className="num">Balance</th><th /></tr>
            </thead>
            <tbody>
              {rows.map((c) => {
                const l = sel.lease(state, c.leaseId)!;
                const r = sel.primaryOf(state, l.id);
                const bal = sel.chargeOutstanding(c);
                const last = c.payments[c.payments.length - 1];
                return (
                  <tr key={c.id}>
                    <td>
                      <Link href={`/admin/residents/${r?.id}?tab=payments`} style={{ textDecoration: "none" }}>
                        <Who name={r?.fullName ?? "—"} sub={`${sel.building(state, l.buildingId)?.name} · ${sel.unitLabel(l)}`} />
                      </Link>
                    </td>
                    <td className="num">{sel.money(c.rentCents)}</td>
                    <td className="num">{c.lateFeeCents ? sel.money(c.lateFeeCents) : c.waivedReason ? <span className="muted" title={c.waivedReason}>waived</span> : "—"}</td>
                    <td className="num">{sel.money(sel.chargePaid(c))}</td>
                    <td>{last ? fmtShort(last.dateIso) : "—"}</td>
                    <td>{last?.method ?? (l.autopay ? "Autopay ACH" : "—")}</td>
                    <td><Pill kind="rent" status={sel.chargeStatus(state, c)} /></td>
                    <td className={`num${bal ? " neg" : ""}`}>{sel.money(bal)}</td>
                    <td className="num">
                      <span className="row" style={{ gap: 6, justifyContent: "flex-end", flexWrap: "nowrap" }}>
                        {bal ? <button className="rc" type="button" disabled={!edit} title={capTitle("edit", edit)} onClick={() => setPaying(c.id)}>Record</button> : null}
                        {bal ? <button className="rc" type="button" disabled={!edit} title={capTitle("edit", edit)} onClick={() => act((s, x) => sendRentReminder(s, x, l.id))}>Remind</button> : null}
                        {c.lateFeeCents ? <button className="rc no" type="button" disabled={!edit} title={capTitle("edit", edit)} onClick={() => waive(c.id)}>Waive fee</button> : null}
                      </span>
                    </td>
                  </tr>
                );
              })}
              {!rows.length ? <tr><td colSpan={9}><div className="empty">Nothing here.</div></td></tr> : null}
            </tbody>
          </table>
        </div>
      </section>
      <RecordPaymentDrawer chargeId={paying} onClose={() => setPaying(null)} />
    </>
  );
}

export function RecordPaymentDrawer({ chargeId, onClose }: { chargeId: string | null; onClose: () => void }) {
  return chargeId ? <RecordPaymentForm key={chargeId} chargeId={chargeId} onClose={onClose} /> : <Drawer open={false} onClose={onClose} title="Record payment"><span /></Drawer>;
}

function RecordPaymentForm({ chargeId, onClose }: { chargeId: string; onClose: () => void }) {
  const { state, act } = useAdmin();
  const c = state.rent.find((x) => x.id === chargeId);
  const out = c ? sel.chargeOutstanding(c) : 0;
  const [amount, setAmount] = useState((out / 100).toFixed(2));
  const [method, setMethod] = useState<RentMethod>("Manual");
  const [date, setDate] = useState(state.todayIso);
  if (!c) return null;
  const l = sel.lease(state, c.leaseId)!;
  const save = () => {
    const res = act((s, x) => recordRentPayment(s, x, chargeId, { amountCents: Math.round(Number(amount) * 100), method, dateIso: date }));
    if (res.ok) onClose();
  };
  return (
    <Drawer
      open
      onClose={onClose}
      eyebrow={`Rent · ${fmtPeriod(c.period)}`}
      title="Record payment"
      footer={<><button className="abtn ghost sm" type="button" onClick={onClose}>Cancel</button><button className="abtn sm" type="button" onClick={save}>Record payment</button></>}
    >
      <Who name={sel.primaryOf(state, l.id)?.fullName ?? ""} sub={`${sel.building(state, l.buildingId)?.name} · ${sel.unitLabel(l)}`} />
      <Kv rows={[["Expected", sel.money(sel.chargeExpected(c))], ["Paid so far", sel.money(sel.chargePaid(c))], ["Outstanding", sel.money(out)]]} />
      <div className="fgrid">
        <Field label="Amount ($)"><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        <Field label="Paid on"><input type="date" value={date} max={state.todayIso} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Method">
          <select value={method} onChange={(e) => setMethod(e.target.value as RentMethod)}>
            <option>Manual</option>
            <option>Autopay ACH</option>
            <option>Other</option>
          </select>
        </Field>
      </div>
      <Alert tone="info">Records a demo entry only. No money moves and the rent system of record is not updated.</Alert>
    </Drawer>
  );
}
