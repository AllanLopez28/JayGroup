"use client";

import Link from "next/link";
import { useState } from "react";
import { useAdmin } from "@/components/admin/AdminProvider";
import { useQuery } from "@/components/admin/hooks";
import { Icon } from "@/components/admin/icons";
import { ResidentPreviewDrawer, useOpenDocument } from "@/components/admin/shared";
import { Alert, Card, Drawer, Empty, Field, Kv, Pill, Stars, SyncNote, Tabs, Tone, capTitle } from "@/components/admin/ui";
import { auditDot } from "@/components/admin/views/OverviewView";
import { RecordPaymentDrawer } from "@/components/admin/views/RentLedgerView";
import {
  editResident,
  messageResident,
  resendInvite,
  setLeaseStatus,
  setPortalAccess,
  toggleAutopay,
  uploadDocument,
} from "@/lib/admin/commands";
import { checkPdf, rememberUpload } from "@/lib/admin/files";
import * as sel from "@/lib/admin/selectors";
import { fmtDate, fmtHour, fmtPeriod, fmtShort, fmtStamp } from "@/lib/admin/time";

type Tab = "overview" | "payments" | "documents" | "renewal" | "requests" | "feedback" | "activity";

export function ResidentFileView({ residentId }: { residentId: string }) {
  const { state, scope, can, act, ask } = useAdmin();
  const q = useQuery();
  const [preview, setPreview] = useState(false);
  const [editing, setEditing] = useState(false);
  const [paying, setPaying] = useState<string | null>(null);
  const openDoc = useOpenDocument();
  const ctx = sel.residentContext(state, residentId);
  if (!ctx || !sel.inScope({ ...scope, selected: "all" }, ctx.building.id)) {
    return (
      <Empty>
        This resident is not in your buildings or no longer exists. <Link className="link" href="/admin/residents">Back to residents</Link>
      </Empty>
    );
  }
  const { resident: r, lease: l, building: b, unit } = ctx;
  const primary = sel.primaryOf(state, l.id) ?? r;
  const household = sel.household(state, l.id);
  const ren = sel.renewalForLease(state, l.id);
  const balance = sel.leaseBalance(state, l.id);
  const money = can("money");
  const edit = can("edit");
  const tab = (q.get("tab", "overview") as Tab) || "overview";
  const charges = state.rent.filter((c) => c.leaseId === l.id).sort((a, c) => c.period.localeCompare(a.period));
  const ids = household.map((x) => x.id);
  const pays = state.payments.filter((p) => ids.includes(p.residentId));
  const bookings = state.bookings.filter((x) => ids.includes(x.residentId));
  const keys = state.keys.filter((x) => ids.includes(x.residentId));
  const docs = sel.documentsForResident(state, primary.id);
  const allDocs = state.documents.filter((d) => d.leaseId === l.id || (d.group === "bld" && (d.buildings === "all" || (Array.isArray(d.buildings) && d.buildings.includes(b.id)))));
  const fb = state.feedback.filter((f) => f.sender.kind === "resident" && ids.includes(f.sender.residentId));
  const refs = new Set([l.id, ...ids, ...bookings.map((x) => x.id), ...keys.map((x) => x.id), ...pays.map((x) => x.id), ...charges.map((x) => x.id), ...(ren ? [ren.id] : []), ...docs.map((d) => d.id)]);
  const activity = state.audit.filter((a) => refs.has(a.refId) || ids.some((id) => a.actor === `resident:${id}`));

  const sendMessage = async () => {
    const subject = await ask({ title: `Message ${primary.fullName}`, input: { label: "Subject", required: true } });
    if (!subject) return;
    const body = await ask({ title: "Message body", body: "Added to the Outbox (simulated). Nothing is delivered.", input: { label: "Message", required: true, multiline: true }, confirmLabel: "Queue message" });
    if (body) act((s, c) => messageResident(s, c, primary.id, subject, body));
  };

  const uploadPrivate = async (file: File | undefined) => {
    if (!file) return;
    const err = await checkPdf(file);
    if (err) {
      ask({ title: "File not accepted", body: err, confirmLabel: "OK" });
      return;
    }
    const title = await ask({ title: "Private document", body: `Visible only to Unit ${unit}. Checked: PDF type, size ≤ 10 MB and %PDF signature (basic check, not a full validation).`, input: { label: "Title", required: true, initial: file.name.replace(/\.pdf$/i, "") }, confirmLabel: "Upload" });
    if (!title) return;
    const res = act((s, c) => uploadDocument(s, c, { group: "lease", title, meta: `Unit ${unit} · uploaded ${fmtShort(s.todayIso)}`, buildings: null, leaseId: l.id, fileName: file.name, sizeBytes: file.size }));
    if (res.ok && res.value) rememberUpload(res.value, file);
  };

  const tabs: { value: Tab; label: string; badge?: number }[] = [
    { value: "overview", label: "Overview" },
    ...(money ? [{ value: "payments" as Tab, label: "Payments" }] : []),
    { value: "documents", label: "Documents", badge: docs.length },
    { value: "renewal", label: "Renewal" },
    { value: "requests", label: "Requests", badge: bookings.length + keys.length },
    { value: "feedback", label: "Feedback", badge: fb.length },
    { value: "activity", label: "Activity" },
  ];

  return (
    <>
      <div className="rhead">
        <div className="ph" style={b.photo ? { backgroundImage: `url(${b.photo})` } : undefined} />
        <div>
          <p className="aeyebrow">
            {b.name} · Unit {unit} · {l.accountNumber}
          </p>
          <h1>{primary.fullName}</h1>
          <div className="row" style={{ gap: 6 }}>
            {household.filter((x) => !x.isPrimary).map((c) => (
              <span className="chip" key={c.id}><Icon name="users" />+ {c.fullName}</span>
            ))}
            <span className="chip">Autopay {l.autopay ? "on" : "off"}</span>
            {primary.portal === "invited" ? <Tone tone="brass">Portal invited</Tone> : null}
            {ren ? <Pill kind="renewal" status={ren.offer.stage} vars={sel.renewalVars(ren)} /> : null}
            {money && balance ? <Tone tone="err">Balance {sel.money(balance)}</Tone> : null}
          </div>
        </div>
        <div className="row">
          <button className="abtn ghost sm" type="button" onClick={() => setPreview(true)}>
            <Icon name="eye" />View as resident
          </button>
          <button className="abtn sm" type="button" disabled={!edit} title={capTitle("edit", edit)} onClick={sendMessage}>
            <Icon name="mail" />Send message
          </button>
        </div>
      </div>

      <Tabs label="Resident file" value={tab} tabs={tabs} onChange={(v) => q.set({ tab: v === "overview" ? null : v })} />

      {tab === "overview" ? (
        <div className="grid2e">
          <Card title="Household & lease" actions={<button className="link" type="button" disabled={!edit} title={capTitle("edit", edit)} onClick={() => setEditing(true)}>Edit</button>}>
            <Kv
              rows={[
                ["Primary resident", primary.fullName],
                ...household.filter((x) => !x.isPrimary).map((c) => ["Co-resident", c.fullName] as [string, string]),
                ["E-mail", primary.email ?? "—"],
                ["Phone", primary.phone ?? "—"],
                ["Lease", `${fmtDate(l.startIso)} – ${fmtDate(l.endIso)}`],
                ["Lease status", l.status.replace("_", " ")],
                ["Monthly rent", sel.money(l.rentCents)],
                ["Security deposit", money ? sel.money(l.depositCents) : "—"],
                ["Autopay", l.autopay ? `On · ${l.bankLabel ?? "bank on file"}` : "Off"],
                ["Portal", primary.portal === "invited" ? "Invited · not activated" : primary.portal === "disabled" ? "Disabled" : `Active · last visit ${primary.lastVisitIso ? fmtShort(primary.lastVisitIso) : "—"}`],
              ]}
            />
            <div className="row" style={{ marginTop: 16 }}>
              {primary.portal === "invited" ? (
                <button className="rc" type="button" disabled={!edit} onClick={() => act((s, c) => resendInvite(s, c, primary.id))}>Resend invite</button>
              ) : (
                <button className="rc" type="button" disabled={!edit} onClick={() => act((s, c) => setPortalAccess(s, c, primary.id, primary.portal === "disabled" ? "active" : "disabled"))}>
                  {primary.portal === "disabled" ? "Restore portal access" : "Disable portal access"}
                </button>
              )}
              <button className="rc" type="button" disabled={!edit} onClick={() => act((s, c) => toggleAutopay(s, c, l.id))}>Autopay {l.autopay ? "off" : "on"}</button>
              {l.status === "active" ? (
                <button className="rc" type="button" disabled={!edit} onClick={async () => { if (await ask({ title: "Record notice to vacate?", body: "Marks the lease and unit as notice given (demo).", confirmLabel: "Record notice" })) act((s, c) => setLeaseStatus(s, c, l.id, "notice")); }}>Record notice</button>
              ) : null}
            </div>
          </Card>
          <Card title="What the resident sees now" sub="Derived from the same demo data">
            <div className="stack" style={{ gap: 10 }}>
              <div className={`alert ${balance ? "err" : "ok"}`}>
                <Icon name={balance ? "clock" : "check"} />
                <span>
                  <b>{balance ? `Balance due ${sel.money(balance)}` : `Next rent ${sel.money(l.rentCents)}`}</b>
                  {balance ? (sel.leaseHasOverdue(state, l.id) ? `Includes charges past the ${state.policies.lateFeeGraceDays}-day grace period` : "Inside the grace period") : l.autopay ? "Charged automatically on the 1st" : "Due on the 1st"}
                </span>
              </div>
              {ren ? (
                <div className="alert info">
                  <Icon name="renew" />
                  <span><b>Lease renewal</b>{sel.residentPreview(state, primary.id)?.renewalLabel}</span>
                </div>
              ) : null}
              <div className="alert warn">
                <Icon name="mega" />
                <span><b>Announcements</b>{state.announcements.filter((a) => sel.announcementVisibleTo(state, a, primary.id)).length} visible to this unit</span>
              </div>
              <p className="note">Example only — the real resident portal is not connected to this panel.</p>
            </div>
          </Card>
        </div>
      ) : null}

      {tab === "payments" && money ? (
        <section className="card p0">
          <div className="tw">
            <table className="tbl">
              <thead>
                <tr><th>Period / date</th><th>Description</th><th className="num">Amount</th><th className="num">Paid</th><th>Status</th><th /></tr>
              </thead>
              <tbody>
                {charges.map((c) => (
                  <tr key={c.id}>
                    <td>{fmtPeriod(c.period)}</td>
                    <td>Rent{c.lateFeeCents ? ` + ${sel.money(c.lateFeeCents, false)} late fee` : ""}{c.waivedReason ? <small className="muted"> · fee waived</small> : null}</td>
                    <td className="num">{sel.money(sel.chargeExpected(c))}</td>
                    <td className="num">{sel.money(sel.chargePaid(c))}</td>
                    <td><Pill kind="rent" status={sel.chargeStatus(state, c)} /></td>
                    <td className="num">{sel.chargeOutstanding(c) ? <button className="rc" type="button" disabled={!edit} title={capTitle("edit", edit)} onClick={() => setPaying(c.id)}>Record payment</button> : null}</td>
                  </tr>
                ))}
                {pays.map((p) => (
                  <tr key={p.id}>
                    <td>{fmtShort(p.createdIso)}</td>
                    <td>{p.purpose === "extra_key" ? "Extra key" : "Space booking"} · {p.requestId}</td>
                    <td className="num">{sel.money(p.amountCents)}</td>
                    <td className="num">{p.refundedCents ? `−${sel.money(p.refundedCents)}` : ""}</td>
                    <td><Pill kind="payment" status={p.status} /></td>
                    <td className="num"><Link className="link" href={`/admin/card-payments?open=${p.id}`}>Details</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {tab === "documents" ? (
        <Card
          title="Documents for this unit"
          sub="Building documents and private lease documents"
          actions={
            <label className={`abtn sm${edit ? "" : " is-disabled"}`} title={capTitle("edit", edit)} style={{ opacity: edit ? 1 : 0.45, cursor: edit ? "pointer" : "not-allowed" }}>
              <Icon name="up" />Upload private document
              <input type="file" accept="application/pdf,.pdf" hidden disabled={!edit} onChange={(e) => { uploadPrivate(e.target.files?.[0]); e.target.value = ""; }} />
            </label>
          }
        >
          <div className="tw">
            <table className="tbl">
              <thead><tr><th>Title</th><th>Type</th><th>Updated</th><th>Resident sees</th><th /></tr></thead>
              <tbody>
                {allDocs.map((d) => (
                  <tr key={d.id}>
                    <td className="w"><b>{d.title}</b><br /><small className="muted">{d.meta}</small></td>
                    <td>{d.group === "bld" ? "Building" : `Private · ${unit}`}</td>
                    <td>{fmtDate(d.updatedIso)}</td>
                    <td>{d.visible ? <Tone tone="ok">Visible</Tone> : <Tone tone="neutral">Hidden</Tone>}</td>
                    <td className="num"><button className="rc" type="button" onClick={() => openDoc(d)}><Icon name="down" />PDF</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      {tab === "renewal" ? (
        ren ? (
          <Card title={ren.hasOffer ? `Renewal ${ren.id}` : "Renewal not offered yet"} actions={<Link className="abtn sm" href={ren.hasOffer ? `/admin/renewals/${ren.id}` : `/admin/renewals?create=${ren.id}`}>{ren.hasOffer ? "Open renewal" : "Create offer"}</Link>}>
            <Kv
              rows={[
                ["Staff status", <Pill key="s" kind="renewal" status={ren.offer.stage} vars={sel.renewalVars(ren)} />],
                ["Current lease ends", fmtDate(ren.offer.currentEndIso)],
                ...ren.offer.options.map((o) => [`${o.termMonths}-month option`, `${sel.money(o.monthlyRentCents)}/mo`] as [string, string]),
                ["Signers", sel.renewalVars(ren).x],
              ]}
            />
            <div style={{ marginTop: 14 }}>
              <SyncNote>{sel.residentPreview(state, primary.id)?.renewalLabel}</SyncNote>
            </div>
          </Card>
        ) : (
          <Empty>No renewal on file for this lease.</Empty>
        )
      ) : null}

      {tab === "requests" ? (
        <section className="card p0">
          <div className="tw">
            <table className="tbl">
              <thead><tr><th>Request</th><th>Details</th><th className="num">Total</th><th>Staff status</th><th>Resident sees</th></tr></thead>
              <tbody>
                {bookings.map((x) => (
                  <tr key={x.id}>
                    <td><Link className="link" href={`/admin/bookings?open=${x.id}`}>{x.id}</Link><br /><small className="muted">Space booking</small></td>
                    <td>{sel.space(state, x.spaceId)?.name} · {fmtShort(x.dateIso)} · {fmtHour(x.startHour)}</td>
                    <td className="num">{x.quote ? sel.money(x.quote.totalCents) : "Free"}</td>
                    <td><Pill kind="booking" status={x.status} vars={sel.bookingVars(state, x)} /></td>
                    <td className="muted">{sel.residentPreview(state, x.residentId)?.bookings.find((y) => y.booking.id === x.id)?.label}</td>
                  </tr>
                ))}
                {keys.map((x) => (
                  <tr key={x.id}>
                    <td><Link className="link" href={`/admin/extra-keys?open=${x.id}`}>{x.id}</Link><br /><small className="muted">Extra key</small></td>
                    <td>{x.quantity} × {x.keyType}</td>
                    <td className="num">{sel.money(x.totalCents)}</td>
                    <td><Pill kind="key" status={x.status} /></td>
                    <td className="muted">{sel.residentPreview(state, x.residentId)?.keys.find((y) => y.key.id === x.id)?.label}</td>
                  </tr>
                ))}
                {!bookings.length && !keys.length ? <tr><td colSpan={5}><div className="empty">No requests.</div></td></tr> : null}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {tab === "feedback" ? (
        fb.length ? (
          <div className="stack">
            {fb.map((f) => (
              <Card key={f.id} title={`${f.topic} · ${fmtShort(f.createdIso)}`} actions={<Pill kind="feedback" status={f.status} />}>
                <Stars n={f.rating} />
                <p style={{ marginTop: 8 }}>{f.message}</p>
                <Link className="link" href={`/admin/feedback?open=${f.id}`}>Open in Feedback</Link>
              </Card>
            ))}
          </div>
        ) : (
          <Empty>No feedback from this household. Anonymous feedback is never linked to a resident.</Empty>
        )
      ) : null}

      {tab === "activity" ? (
        <Card>
          {activity.length ? (
            <ul className="feed">
              {activity.map((a) => (
                <li key={a.id}>
                  <span className={`d ${auditDot(a)}`} />
                  <span>{a.action} <span className="muted">· {a.actor}{a.change ? ` · ${a.change}` : ""}</span></span>
                  <small>{fmtStamp(a.atIso)}</small>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No activity yet.</Empty>
          )}
        </Card>
      ) : null}

      <ResidentPreviewDrawer residentId={primary.id} open={preview} onClose={() => setPreview(false)} />
      <EditResidentDrawer key={`${primary.id}-${editing}`} residentId={primary.id} open={editing} onClose={() => setEditing(false)} />
      <RecordPaymentDrawer chargeId={paying} onClose={() => setPaying(null)} />
    </>
  );
}

function EditResidentDrawer({ residentId, open, onClose }: { residentId: string; open: boolean; onClose: () => void }) {
  const { state, act } = useAdmin();
  const r = sel.resident(state, residentId);
  const [f, setF] = useState({ fullName: r?.fullName ?? "", email: r?.email ?? "", phone: r?.phone ?? "" });
  if (!r) return null;
  const save = () => {
    if (act((s, c) => editResident(s, c, residentId, f)).ok) onClose();
  };
  return (
    <Drawer open={open} onClose={onClose} eyebrow="Resident" title="Edit resident" footer={<><button className="abtn ghost sm" type="button" onClick={onClose}>Cancel</button><button className="abtn sm" type="button" onClick={save}>Save</button></>}>
      <Field label="Full name"><input value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} /></Field>
      <Field label="E-mail"><input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
      <Field label="Phone"><input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
      <Alert tone="info">Changes stay in this browser&apos;s demo data. The resident portal is not updated.</Alert>
    </Drawer>
  );
}
