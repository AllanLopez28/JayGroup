"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAdmin } from "@/components/admin/AdminProvider";
import { useQuery } from "@/components/admin/hooks";
import { Icon } from "@/components/admin/icons";
import { Alert, Card, Drawer, Empty, Field, Kv, PageHead, Pill, Seg, SyncNote, Timeline, Who, capTitle } from "@/components/admin/ui";
import { methodLabel, renewalStepIndex } from "@/lib/admin/adapters";
import {
  approveUpload,
  completeVisit,
  confirmVisit,
  countersign,
  createRenewalOffer,
  editRenewalOffer,
  markEsignSent,
  proposeVisitTime,
  recordSignature,
  replyRenewalQuestion,
  requestChanges,
  resendEnvelope,
  sendRenewalReminder,
  simulateAcceptOffer,
  simulateChooseMethod,
  simulateDeclineOffer,
  simulateUpload,
  type OfferInput,
} from "@/lib/admin/commands";
import { openBlob, samplePdf } from "@/lib/admin/files";
import * as sel from "@/lib/admin/selectors";
import { residentLabel } from "@/lib/admin/status";
import { addDays, daysBetween, fmtDate, fmtShort, fmtStamp } from "@/lib/admin/time";
import type { AdminRenewal } from "@/lib/admin/types";
import type { RenewalStage } from "@/lib/renewals/types";

const COLS: [string, RenewalStage[], string][] = [
  ["Not offered", ["not_due"], "Staff"],
  ["Offer sent", ["offer"], "Resident"],
  ["Choosing method", ["method"], "Resident"],
  ["E-sign", ["esign_requested", "esign_sent"], "Mixed"],
  ["Visit", ["visit_requested", "visit_scheduled"], "Staff"],
  ["Upload", ["upload", "upload_review", "changes"], "Mixed"],
  ["Countersign", ["countersign"], "Manager"],
  ["Renewed", ["completed"], ""],
  ["Not renewing", ["declined"], "Staff"],
];

function leaseOf(state: ReturnType<typeof useAdmin>["state"], r: AdminRenewal) {
  return sel.lease(state, r.leaseId)!;
}

export function RenewalsView() {
  const { state, scope, can } = useAdmin();
  const q = useQuery();
  const router = useRouter();
  const mode = q.get("view", "pipeline");
  const staffOnly = q.get("filter") === "staff";
  const list = state.renewals
    .filter((r) => sel.inScope(scope, leaseOf(state, r).buildingId))
    .filter((r) => !staffOnly || (sel.renewalNeedsStaff(r) && r.offer.stage !== "not_due"));
  const open = (r: AdminRenewal) => (r.hasOffer && r.offer.stage !== "not_due" ? router.push(`/admin/renewals/${r.id}`) : q.set({ create: r.id }));
  const notDue = list.filter((r) => r.offer.stage === "not_due");
  return (
    <>
      <PageHead eyebrow="Operations" title="Lease renewals" lead="Every renewal as a pipeline. Gold cards are waiting for staff. E-sign and visits are simulated: no envelope or calendar invite is really sent.">
        <Seg label="View" value={mode} onChange={(v) => q.set({ view: v === "pipeline" ? null : v })} options={[{ value: "pipeline", label: "Pipeline" }, { value: "table", label: "Table" }]} />
        {notDue[0] ? (
          <button className="abtn sm" type="button" disabled={!can("renew")} title={capTitle("renew", can("renew"))} onClick={() => q.set({ create: notDue[0].id })}>
            <Icon name="plus" />Create offer
          </button>
        ) : null}
      </PageHead>
      <div className="filters">
        <Seg label="Filter" value={staffOnly ? "staff" : ""} onChange={(v) => q.set({ filter: v })} options={[{ value: "", label: "All" }, { value: "staff", label: "Needs staff" }]} />
      </div>
      {mode === "table" ? (
        <section className="card p0">
          <div className="tw">
            <table className="tbl">
              <thead>
                <tr><th>Ref</th><th>Residents</th><th>Lease ends</th><th>Accepted option</th><th>Method</th><th>Stage</th><th>Respond by</th><th>Sign by</th><th>Viewed</th></tr>
              </thead>
              <tbody>
                {list.map((r) => {
                  const l = leaseOf(state, r);
                  const acc = r.offer.options.find((o) => o.termMonths === r.offer.acceptedTermMonths);
                  return (
                    <tr key={r.id} className="click" tabIndex={0} onClick={() => open(r)} onKeyDown={(e) => e.key === "Enter" && open(r)}>
                      <td><b>{r.hasOffer ? r.id : "—"}</b></td>
                      <td><Who name={sel.residentName(state, r.residentId)} sub={`${sel.building(state, l.buildingId)?.name} · ${sel.unitLabel(l)}`} /></td>
                      <td>{fmtDate(r.offer.currentEndIso)}<br /><small className="muted">{daysBetween(state.todayIso, r.offer.currentEndIso)} days</small></td>
                      <td>{acc ? `${acc.termMonths} mo · ${sel.money(acc.monthlyRentCents, false)}` : "—"}</td>
                      <td>{methodLabel(r.offer.method) || "—"}</td>
                      <td><Pill kind="renewal" status={r.offer.stage} vars={sel.renewalVars(r)} /></td>
                      <td>{r.offer.respondByIso ? fmtDate(r.offer.respondByIso) : "—"}</td>
                      <td>{r.offer.signByIso ? fmtDate(r.offer.signByIso) : "—"}</td>
                      <td>{r.offer.viewedAtIso ? fmtShort(r.offer.viewedAtIso) : <span className="muted">Not yet</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <div className="kb">
          {COLS.map(([label, sts, who]) => {
            const items = list.filter((r) => sts.includes(r.offer.stage));
            return (
              <div className="col" key={label}>
                <h3><span>{label}{who ? <> <em>{who}</em></> : null}</span><span className="n">{items.length}</span></h3>
                {items.map((r) => {
                  const l = leaseOf(state, r);
                  const acc = r.offer.options.find((o) => o.termMonths === r.offer.acceptedTermMonths);
                  return (
                    <button key={r.id} className={`kc${sel.renewalNeedsStaff(r) ? " act" : ""}`} type="button" onClick={() => open(r)}>
                      <span className="row" style={{ justifyContent: "space-between" }}>
                        <b>{sel.residentName(state, r.residentId)}</b>
                        <small>{r.hasOffer ? r.id : "No offer"}</small>
                      </span>
                      <small>{sel.building(state, l.buildingId)?.name} · {sel.unitLabel(l)} · ends {fmtDate(r.offer.currentEndIso)}</small>
                      <Pill kind="renewal" status={r.offer.stage} vars={sel.renewalVars(r)} />
                      <span className="ft">
                        <span>{acc ? `${acc.termMonths} mo · ${sel.money(acc.monthlyRentCents, false)}` : `${sel.money(r.offer.currentRentCents, false)} now`}</span>
                        <span>{methodLabel(r.offer.method)}</span>
                      </span>
                    </button>
                  );
                })}
                {!items.length ? <span className="muted" style={{ fontSize: 12.5, padding: 6 }}>Empty</span> : null}
              </div>
            );
          })}
        </div>
      )}
      <OfferDrawer renewalId={q.get("create") || null} onClose={() => q.set({ create: null })} />
    </>
  );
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
  const save = () => {
    if (edit) {
      if (act((s, c) => editRenewalOffer(s, c, renewalId, input)).ok) onClose();
      return;
    }
    const res = act((s, c) => createRenewalOffer(s, c, renewalId, input));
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
      <div className="checks">
        <label><input type="checkbox" checked={f.use12} onChange={(e) => setF({ ...f, use12: e.target.checked })} />12-month term</label>
      </div>
      {f.use12 ? <Field label="12-month rent ($/mo)"><input inputMode="decimal" value={f.rent12} onChange={(e) => setF({ ...f, rent12: e.target.value })} /></Field> : null}
      <div className="checks">
        <label><input type="checkbox" checked={f.use24} onChange={(e) => setF({ ...f, use24: e.target.checked })} />24-month term</label>
      </div>
      {f.use24 ? <Field label="24-month rent ($/mo)"><input inputMode="decimal" value={f.rent24} onChange={(e) => setF({ ...f, rent24: e.target.value })} /></Field> : null}
      <div className="fgrid">
        <Field label="Respond by"><input type="date" value={f.respondBy} min={state.todayIso} onChange={(e) => setF({ ...f, respondBy: e.target.value })} /></Field>
        <Field label="Sign by"><input type="date" value={f.signBy} min={f.respondBy} onChange={(e) => setF({ ...f, signBy: e.target.value })} /></Field>
      </div>
      <Alert tone="info">Terms start the day after the current lease ends. The resident is notified through the Outbox (simulated). Rent amounts are demo suggestions (+3% / +5%); TODO(client): real pricing rules.</Alert>
    </Drawer>
  );
}

/* ---------------- detail ---------------- */

const STEPS = ["Offer", "Accept", "Sign", "Countersign", "Renewed"];

export function RenewalDetailView({ renewalId }: { renewalId: string }) {
  const { state, scope, can, act, ask } = useAdmin();
  const [editing, setEditing] = useState(false);
  const [reply, setReply] = useState("");
  const r = sel.renewal(state, renewalId);
  if (!r) {
    return <Empty>Renewal {renewalId} not found. <Link className="link" href="/admin/renewals">Back to renewals</Link></Empty>;
  }
  const l = sel.lease(state, r.leaseId)!;
  const b = sel.building(state, l.buildingId)!;
  if (!sel.inScope({ ...scope, selected: "all" }, b.id)) return <Empty>This renewal is outside your buildings.</Empty>;
  const o = r.offer;
  const at = renewalStepIndex(o.stage);
  const renew = can("renew");
  const dis = { disabled: !renew, title: capTitle("renew", renew) };
  const household = sel.household(state, l.id);
  const acc = o.options.find((x) => x.termMonths === o.acceptedTermMonths);
  const timeline = state.audit.filter((a) => a.refId === r.id);
  const run = (fn: Parameters<typeof act>[0]) => act(fn);

  const changes = async () => {
    const reasons = await ask({ title: "Request changes", body: "Comma-separated reasons, e.g. Missing initials, Wrong date, Page missing.", input: { label: "Reasons", required: true, initial: "Missing initials" }, confirmLabel: "Continue", tone: "danger" });
    if (!reasons) return;
    const comment = await ask({ title: "Comment for the resident (optional)", input: { label: "Comment", multiline: true }, confirmLabel: "Request changes", tone: "danger" });
    if (comment === null) return;
    run((s, c) => requestChanges(s, c, r.id, reasons.split(",").map((x) => x.trim()).filter(Boolean), comment));
  };
  const propose = async () => {
    const date = await ask({ title: "Propose another visit time", input: { label: "Date (YYYY-MM-DD)", required: true, initial: addDays(state.todayIso, 3) }, confirmLabel: "Continue" });
    if (!date) return;
    const win = await ask({ title: "Time window", input: { label: "Window", required: true, initial: "10 AM – 12 PM" }, confirmLabel: "Propose time" });
    if (win) run((s, c) => proposeVisitTime(s, c, r.id, { dateIso: date, windowStart: "10:00", windowLabel: win }));
  };
  const ics = () => {
    const v = o.signing.visit;
    if (!v) return;
    const d = v.dateIso.replace(/-/g, "");
    const t = v.windowStart.replace(":", "");
    const text = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//The Jay Group//Staff panel demo//EN", "BEGIN:VEVENT", `UID:${r.id}-visit@demo.invalid`, `DTSTART:${d}T${t}00`, `SUMMARY:DEMO · Lease signing visit · ${r.id}`, `DESCRIPTION:Demo calendar file. ${b.name} Unit ${sel.unitLabel(l)}.`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    openBlob(new Blob([text], { type: "text/calendar" }));
  };

  let panel: React.ReactNode = null;
  const signers = (
    <ol className="tl">
      {o.signing.signers.map((s) => (
        <li key={s.residentId}>
          <span className="dot" style={s.signed ? { background: "var(--ok)", borderColor: "var(--ok)" } : undefined} />
          <span><b>{s.name}</b><small>{s.signed ? "Signed" : s.reminderSent ? "Waiting · reminder sent" : "Waiting for signature"}</small></span>
        </li>
      ))}
    </ol>
  );
  switch (o.stage) {
    case "not_due":
      panel = <><Alert tone="warn" title="No offer yet">Lease ends {fmtDate(o.currentEndIso)} ({daysBetween(state.todayIso, o.currentEndIso)} days).</Alert><div className="row"><Link className="abtn" href={`/admin/renewals?create=${r.id}`}>Create offer</Link></div></>;
      break;
    case "offer":
    case "method":
      panel = (
        <>
          <Alert tone="info" title="Waiting for the resident">{o.stage === "offer" ? `Offer viewed ${o.viewedAtIso ? fmtShort(o.viewedAtIso) : "— not yet"}. They choose a term and accept in Lease renewal.` : `Accepted ${acc?.termMonths} months. They are choosing how to sign.`}</Alert>
          <div className="row">
            <button className="abtn ghost sm" type="button" {...dis} onClick={() => run((s, c) => sendRenewalReminder(s, c, r.id))}>Send reminder</button>
            {o.stage === "offer" ? <button className="abtn ghost sm" type="button" {...dis} onClick={() => setEditing(true)}>Edit offer</button> : null}
          </div>
        </>
      );
      break;
    case "esign_requested":
      panel = <><Alert tone="warn" title="Resident chose e-sign">Prepare the envelope in the e-sign provider (not connected in this demo), then mark it sent.</Alert><div className="row"><button className="abtn" type="button" {...dis} onClick={() => run((s, c) => markEsignSent(s, c, r.id))}>Mark envelope sent (simulated)</button></div></>;
      break;
    case "esign_sent":
      panel = (
        <>
          <p className="lbl">Signatures</p>
          {signers}
          <div className="row">
            <button className="abtn ghost sm" type="button" {...dis} onClick={() => run((s, c) => recordSignature(s, c, r.id))}>Record next signature · {o.signing.signers.find((s) => !s.signed)?.name}</button>
            <button className="link" type="button" {...dis} onClick={() => run((s, c) => resendEnvelope(s, c, r.id))}>Resend envelope</button>
          </div>
        </>
      );
      break;
    case "visit_requested":
    case "visit_scheduled": {
      const v = o.signing.visit;
      panel = (
        <>
          {v ? <Kv rows={[["Window", `${fmtDate(v.dateIso, { weekday: "short", month: "short", day: "numeric" })} · ${v.windowLabel}`], ["Phone", v.phone || "—"], ["Language", v.language], ["Attendees", v.attendeeIds.map((id) => sel.residentName(state, id)).join(", ")], ["Notes", v.notes || "—"]]} /> : null}
          <div className="row">
            {o.stage === "visit_requested" ? (
              <>
                <button className="abtn" type="button" {...dis} onClick={() => run((s, c) => confirmVisit(s, c, r.id))}>Confirm visit</button>
                <button className="abtn ghost" type="button" {...dis} onClick={propose}>Propose another time</button>
              </>
            ) : (
              <>
                <button className="abtn" type="button" {...dis} onClick={() => run((s, c) => completeVisit(s, c, r.id))}>Mark signed at visit</button>
                <button className="abtn ghost" type="button" {...dis} onClick={propose}>Reschedule</button>
                <button className="abtn ghost" type="button" onClick={ics}><Icon name="down" />.ics (demo)</button>
              </>
            )}
          </div>
        </>
      );
      break;
    }
    case "upload":
    case "changes":
      panel = <Alert tone="info" title={o.stage === "changes" ? "Changes requested" : "Waiting for the upload"}>{o.stage === "changes" ? `Reasons: ${o.signing.changeReasons.join(", ")}${o.signing.changeComment ? ` — “${o.signing.changeComment}”` : ""}` : "The resident downloads, signs and uploads the lease."}</Alert>;
      break;
    case "upload_review":
      panel = (
        <>
          <p className="lbl">Uploaded versions</p>
          {o.signing.uploads.map((u) => u.files.map((file) => (
            <div key={file.id} className="row" style={{ justifyContent: "space-between", border: "1px solid var(--line)", borderRadius: 10, padding: "10px 12px" }}>
              <span><Icon name="doc" /> v{u.version} · {file.name} <small className="muted">· {fmtStamp(u.submittedAtIso.slice(0, 16))}</small></span>
              <button className="rc" type="button" onClick={() => openBlob(samplePdf(`Signed renewal ${r.id}`, [file.name, "Sample stand-in: the resident's real file is not stored in this demo."]))}><Icon name="down" />Download</button>
            </div>
          )))}
          <div className="row">
            <button className="abtn" type="button" {...dis} onClick={() => run((s, c) => approveUpload(s, c, r.id))}>Approve upload</button>
            <button className="abtn danger" type="button" {...dis} onClick={changes}>Request changes</button>
          </div>
        </>
      );
      break;
    case "countersign":
      panel = <><p className="lbl">All residents signed</p>{signers}<div className="row"><button className="abtn gold" type="button" {...dis} onClick={() => run((s, c) => countersign(s, c, r.id))}>Countersign as {b.managerName === "Unassigned" ? "leasing team" : b.managerName}</button></div></>;
      break;
    case "completed":
      panel = <Alert tone="ok" title="Renewed">The signed lease is in the resident&apos;s Documents (demo). Lease ends {fmtDate(l.endIso)}.</Alert>;
      break;
    case "declined":
      panel = (
        <>
          <Alert tone="err" title="Not renewing">Reason given: {o.declineReason ?? "—"}. Plan the move-out and list the unit.</Alert>
          <div className="row"><button className="abtn ghost sm" type="button" {...dis} onClick={() => setEditing(true)}>Re-open with a new offer</button></div>
        </>
      );
      break;
  }

  return (
    <>
      <div className="rhead">
        <div className="ph" style={b.photo ? { backgroundImage: `url(${b.photo})` } : undefined} />
        <div>
          <p className="aeyebrow">{r.hasOffer ? r.id : "No offer"} · {b.name} · Unit {sel.unitLabel(l)} · Manager {b.managerName}</p>
          <h1>{household.map((h) => h.fullName.split(" ")[0]).join(" & ")} {household[0]?.fullName.split(" ").slice(1).join(" ")}</h1>
          <div className="row" style={{ gap: 6 }}>
            <Pill kind="renewal" status={o.stage} vars={sel.renewalVars(r)} />
            <span className="chip">Lease ends {fmtDate(o.currentEndIso)}</span>
            {o.method ? <span className="chip">{methodLabel(o.method)}</span> : null}
          </div>
        </div>
        <div className="row"><Link className="abtn ghost sm" href={`/admin/residents/${r.residentId}?tab=renewal`}>Resident file</Link></div>
      </div>
      <ol className="card steps5" style={{ listStyle: "none", display: "grid", gap: 10, padding: "14px 18px", margin: "0 0 18px" }} aria-label="Renewal progress">
        {STEPS.map((label, i) => (
          <li key={label} className="row" style={{ gap: 8, fontSize: 13.5, flexWrap: "nowrap", ...(i <= at ? { fontWeight: 700 } : { color: "var(--slate)" }) }} aria-current={i === at ? "step" : undefined}>
            <span style={{ width: 26, height: 26, borderRadius: "50%", display: "grid", placeItems: "center", fontSize: 12, fontWeight: 700, flex: "none", ...(i < at ? { background: "var(--navy)", color: "#fff" } : i === at ? { background: "var(--brass)", color: "var(--night)" } : { border: "1.5px solid var(--line-2)" }) }}>
              {i < at ? "✓" : i + 1}
            </span>
            {label}
          </li>
        ))}
      </ol>
      <div className="grid2">
        <div className="stack">
          <Card title="Staff action" sub="Only actions valid for this stage are shown">
            <div className="stack" style={{ gap: 14 }}>{panel}</div>
          </Card>
          <Card title="Offer terms" sub={o.stage === "offer" || o.stage === "not_due" ? "Editable" : "Locked after acceptance"}>
            <div className="price">
              <div><small>Current rent</small><b>{sel.money(o.currentRentCents, false)}</b></div>
              {o.options.map((x) => <div key={x.termMonths}><small>{x.termMonths} months{o.acceptedTermMonths === x.termMonths ? " · accepted" : ""}</small><b>{sel.money(x.monthlyRentCents, false)}</b></div>)}
            </div>
            <div style={{ marginTop: 14 }}>
              <Kv rows={[["Respond by", o.respondByIso ? fmtDate(o.respondByIso) : "—"], ["Sign by", o.signByIso ? fmtDate(o.signByIso) : "—"], ...o.options.map((x) => [`${x.termMonths}-month term`, `${x.startLabel} – ${x.endLabel}`] as [string, string])]} />
            </div>
          </Card>
          <Card title="Questions from residents">
            {r.questions.length ? r.questions.map((qq) => (
              <div key={qq.id} className="stack" style={{ gap: 10 }}>
                <Alert tone="info" title={`${qq.fromName} · ${fmtShort(qq.atIso)}`}>{qq.text}</Alert>
                {qq.reply ? (
                  <Alert tone="ok" title={`Reply · ${qq.reply.by} · ${fmtShort(qq.reply.atIso)}`}>{qq.reply.text}</Alert>
                ) : (
                  <>
                    <Field label="Reply"><textarea value={reply} placeholder="Queued in the Outbox (simulated)" onChange={(e) => setReply(e.target.value)} /></Field>
                    <div className="row end"><button className="abtn sm" type="button" {...dis} onClick={() => { if (act((s, c) => replyRenewalQuestion(s, c, r.id, qq.id, reply)).ok) setReply(""); }}>Send reply</button></div>
                  </>
                )}
              </div>
            )) : <Empty>No questions.</Empty>}
          </Card>
        </div>
        <div className="stack">
          <Card title="Signers">{signers}</Card>
          <SyncNote>{residentLabel("renewal", o.stage, sel.renewalVars(r))} — in Lease renewal and the Overview banner (preview; the real portal keeps its own demo data).</SyncNote>
          {renew && !["completed", "not_due", "declined", "countersign"].includes(o.stage) ? (
            <Card title="Simulate the resident (demo)" sub="Moves the flow as if the resident acted">
              <div className="row">
                {o.stage === "offer" ? o.options.map((x) => <button key={x.termMonths} className="rc" type="button" onClick={() => run((s, c) => simulateAcceptOffer(s, c, r.id, x.termMonths))}>Accept {x.termMonths} mo</button>) : null}
                {o.stage === "offer" ? <button className="rc no" type="button" onClick={async () => { const why = await ask({ title: "Simulate decline", input: { label: "Reason", initial: "Moving out of the city" }, confirmLabel: "Simulate" }); if (why !== null) run((s, c) => simulateDeclineOffer(s, c, r.id, why)); }}>Decline</button> : null}
                {o.stage === "method" ? (["esign", "visit", "upload"] as const).map((m) => <button key={m} className="rc" type="button" onClick={() => run((s, c) => simulateChooseMethod(s, c, r.id, m))}>Choose {methodLabel(m)}</button>) : null}
                {o.stage === "upload" || o.stage === "changes" ? <button className="rc" type="button" onClick={() => run((s, c) => simulateUpload(s, c, r.id))}>Upload signed lease</button> : null}
                {["esign_requested", "esign_sent", "visit_requested", "visit_scheduled", "upload_review"].includes(o.stage) ? <span className="muted" style={{ fontSize: 12.5 }}>Waiting on staff — use the actions on the left.</span> : null}
              </div>
            </Card>
          ) : null}
          <Card title="Timeline">
            <Timeline items={timeline.map((a) => ({ title: <b>{a.action}</b>, sub: `${a.actor} · ${fmtStamp(a.atIso)}${a.change ? ` · ${a.change}` : ""}` }))} />
          </Card>
        </div>
      </div>
      <OfferDrawer renewalId={editing ? r.id : null} edit={o.stage === "offer"} onClose={() => setEditing(false)} />
    </>
  );
}
