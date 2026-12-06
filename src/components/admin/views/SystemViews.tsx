"use client";

import { useState } from "react";
import { useAdmin } from "@/components/admin/AdminProvider";
import { useQuery } from "@/components/admin/hooks";
import { Icon } from "@/components/admin/icons";
import { adminStore } from "@/components/admin/store";
import { Alert, Card, Drawer, Empty, Field, Kv, PageHead, Pill, Tabs, Toggle, Tone, capTitle } from "@/components/admin/ui";
import { auditDot, auditInScope } from "@/components/admin/views/OverviewView";
import {
  addAgreementVersion,
  addPricingVersion,
  advanceDemoClock,
  blockDate,
  generateDemoRequests,
  inviteStaffUser,
  publishAgreement,
  releaseExpiredHolds,
  resendMessage,
  savePolicies,
  saveTemplate,
  setDemoDate,
  simulateDispute,
  toggleSpace,
  toggleStaffUser,
  unblockDate,
} from "@/lib/admin/commands";
import { checkPdf, downloadText, openBlob, rememberUpload, samplePdf, toCsv, uploadedFile } from "@/lib/admin/files";
import * as sel from "@/lib/admin/selectors";
import { addDays, fmtHour, fmtLongDay, fmtShort, fmtStamp } from "@/lib/admin/time";
import type { AdminSpace, AuditEntity, Policies, StaffRole } from "@/lib/admin/types";

const dollars = (c: number) => (c / 100).toFixed(2);
const toCents = (v: string) => Math.round(Number(v) * 100);

/* ================= spaces ================= */

export function SpacesView() {
  const { state, scope, can, act, ask } = useAdmin();
  const [pricingFor, setPricingFor] = useState<string | null>(null);
  const [blockFor, setBlockFor] = useState<string | null>(null);
  const spaces = state.spaces.filter((s) => sel.inScope(scope, s.buildingId));
  const sys = can("system");
  const t = capTitle("system", sys);

  const newAgreement = async (s: AdminSpace, file: File | undefined) => {
    if (!file) return;
    const err = await checkPdf(file);
    if (err) {
      ask({ title: "File not accepted", body: err, confirmLabel: "OK" });
      return;
    }
    const res = act((st, c) => addAgreementVersion(st, c, s.id, file.name));
    if (res.ok) rememberUpload(`agreement:${s.id}:v${s.agreements.length + 1}`, file);
  };
  const openAgreement = (s: AdminSpace, version: string) => {
    const blob = uploadedFile(`agreement:${s.id}:${version}`);
    openBlob(blob ?? samplePdf(`${s.name} · Usage agreement ${version}`, ["DEMO SAMPLE — not a real agreement.", `Space: ${s.name}`, `Version: ${version}`]));
  };

  return (
    <>
      <PageHead eyebrow="System" title="Spaces & pricing" lead="Bookable spaces, hours and rules. New pricing versions apply to new bookings only; existing bookings keep the quote they were made with." />
      <div className="stack">
        {spaces.map((s) => {
          const p = sel.currentPricing(state, s);
          const next = sel.scheduledPricing(state, s);
          const ag = sel.currentAgreement(s);
          const draft = s.agreements.find((a) => a.status === "draft");
          return (
            <section key={s.id} className="card">
              <div className="chead">
                <div className="row" style={{ gap: 12 }}>
                  <span className="av" style={{ borderRadius: 10, width: 40, height: 40 }}><Icon name="cal" /></span>
                  <span>
                    <p className="aeyebrow" style={{ margin: 0 }}>{s.category} · {sel.building(state, s.buildingId)?.name}</p>
                    <h2 style={{ fontSize: 18 }}>{s.name}</h2>
                  </span>
                </div>
                <span className="row">
                  <span className="muted" style={{ fontSize: 13 }}>{s.openHour === 0 && s.closeHour === 24 ? "Open 24 hours" : `${fmtHour(s.openHour)} – ${fmtHour(s.closeHour)}`}</span>
                  {!s.active ? <Tone tone="err">Not bookable</Tone> : null}
                  <Toggle on={s.active} label={`${s.name} bookable`} disabled={!sys} title={t} onClick={() => act((st, c) => toggleSpace(st, c, s.id))} />
                </span>
              </div>
              {p ? (
                <div className="price">
                  {([
                    ["Per hour", sel.money(p.hourlyRateCents, false)],
                    ["Minimum", `${p.minHours} h · ${sel.money(p.hourlyRateCents * p.minHours, false)}`],
                    ["Cleaning fee", p.cleaningFeeCents ? sel.money(p.cleaningFeeCents, false) : "—"],
                    ["Max guests", p.maxGuests || "—"],
                    ["Overtime", p.overtimeCents ? `${sel.money(p.overtimeCents)} / ${p.overtimeMinutes} min` : "—"],
                    ["Late cancel fee", p.lateCancellationFeeCents ? sel.money(p.lateCancellationFeeCents, false) : "—"],
                    ["Free cancel", `${p.freeCancellationDays} days`],
                    ["Agreement", ag ? `${ag.version} · PDF` : "None"],
                  ] as const).map(([l, v]) => <div key={l}><small>{l}</small><b>{v}</b></div>)}
                </div>
              ) : <p className="muted">Free to book · approval by staff.</p>}
              <div className="grid2" style={{ marginTop: 14 }}>
                <div>
                  {s.pricing.length ? <><p className="lbl">Pricing versions</p>
                  <ul className="feed">
                    {s.pricing.map((v) => (
                      <li key={v.version}>
                        <span className={`d${v === p ? " staff" : ""}`} />
                        <span>v{v.version} · {sel.money(v.hourlyRateCents)}/hr · min {v.minHours} h {v === p ? <Tone tone="ok">current</Tone> : next.includes(v) ? <Tone tone="info">scheduled</Tone> : <span className="muted">past</span>}</span>
                        <small>from {fmtShort(v.effectiveIso)}</small>
                      </li>
                    ))}
                  </ul></> : null}
                  <p className="lbl" style={{ marginTop: s.pricing.length ? 12 : 0 }}>Agreement versions</p>
                  <ul className="feed">
                    {s.agreements.map((a) => (
                      <li key={a.version}>
                        <span className={`d${a.status === "published" ? " staff" : ""}`} />
                        <span>{a.version} · {a.status}{a.fileName ? ` · ${a.fileName}` : ""} <button className="link" type="button" onClick={() => openAgreement(s, a.version)}>Open</button>{a.status === "draft" ? <> · <button className="link" type="button" disabled={!sys} onClick={() => act((st, c) => publishAgreement(st, c, s.id, a.version))}>Publish</button></> : null}</span>
                        <small>{fmtShort(a.createdIso)}</small>
                      </li>
                    ))}
                    {!s.agreements.length ? <li><span className="d" /><span className="muted">No agreement required</span><small /></li> : null}
                  </ul>
                </div>
                <div>
                  <p className="lbl">Blocked dates</p>
                  <ul className="feed">
                    {s.blocked.map((b) => (
                      <li key={b.dateIso}>
                        <span className="d sys" />
                        <span>{fmtShort(b.dateIso)} · {b.reason} {b.dateIso >= state.todayIso ? <button className="link" type="button" disabled={!sys} onClick={() => act((st, c) => unblockDate(st, c, s.id, b.dateIso))}>Unblock</button> : null}</span>
                        <small />
                      </li>
                    ))}
                    {!s.blocked.length ? <li><span className="d" /><span className="muted">No blocked dates</span><small /></li> : null}
                  </ul>
                </div>
              </div>
              <div className="row end" style={{ marginTop: 14 }}>
                <button className="abtn ghost sm" type="button" disabled={!sys} title={t} onClick={() => setBlockFor(s.id)}>Block a date</button>
                <label className="abtn ghost sm" style={sys && !draft ? undefined : { opacity: 0.45, cursor: "not-allowed" }} title={draft ? "Publish the current draft first" : t}>
                  New agreement version (PDF)
                  <input type="file" accept="application/pdf,.pdf" hidden disabled={!sys || !!draft} onChange={(e) => { newAgreement(s, e.target.files?.[0]); e.target.value = ""; }} />
                </label>
                <button className="abtn sm" type="button" disabled={!sys} title={t} onClick={() => setPricingFor(s.id)}>New pricing version</button>
              </div>
            </section>
          );
        })}
        {!spaces.length ? <Empty>No spaces in this scope.</Empty> : null}
      </div>
      {pricingFor ? <PricingDrawer key={pricingFor} spaceId={pricingFor} onClose={() => setPricingFor(null)} /> : null}
      {blockFor ? <BlockDrawer key={blockFor} spaceId={blockFor} onClose={() => setBlockFor(null)} /> : null}
    </>
  );
}

function PricingDrawer({ spaceId, onClose }: { spaceId: string; onClose: () => void }) {
  const { state, act } = useAdmin();
  const s = state.spaces.find((x) => x.id === spaceId)!;
  const p = sel.currentPricing(state, s);
  const [f, setF] = useState({
    effectiveIso: addDays(state.todayIso, 1),
    rate: dollars(p?.hourlyRateCents ?? 0),
    minHours: String(p?.minHours ?? 1),
    clean: dollars(p?.cleaningFeeCents ?? 0),
    maxGuests: String(p?.maxGuests ?? 0),
    otMin: String(p?.overtimeMinutes ?? 30),
    ot: dollars(p?.overtimeCents ?? 0),
    late: dollars(p?.lateCancellationFeeCents ?? 0),
    free: String(p?.freeCancellationDays ?? 0),
  });
  const save = () => {
    const res = act((st, c) => addPricingVersion(st, c, spaceId, {
      effectiveIso: f.effectiveIso,
      hourlyRateCents: toCents(f.rate),
      minHours: Number(f.minHours),
      cleaningFeeCents: toCents(f.clean),
      maxGuests: Number(f.maxGuests),
      overtimeMinutes: Number(f.otMin),
      overtimeCents: toCents(f.ot),
      lateCancellationFeeCents: toCents(f.late),
      freeCancellationDays: Number(f.free),
    }));
    if (res.ok) onClose();
  };
  const fld = (k: keyof typeof f, label: string) => <Field label={label}><input inputMode="decimal" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></Field>;
  return (
    <Drawer open onClose={onClose} eyebrow={s.name} title="New pricing version" footer={<><button className="abtn ghost sm" type="button" onClick={onClose}>Cancel</button><button className="abtn sm" type="button" onClick={save}>Save version</button></>}>
      <Alert tone="info">Applies to bookings requested from the effective date. Existing bookings keep their stored quote.</Alert>
      <Field label="Effective from"><input type="date" min={state.todayIso} value={f.effectiveIso} onChange={(e) => setF({ ...f, effectiveIso: e.target.value })} /></Field>
      <div className="fgrid">
        {fld("rate", "Per hour ($)")}
        {fld("minHours", "Minimum hours")}
        {fld("clean", "Cleaning fee ($)")}
        {fld("maxGuests", "Max guests")}
        {fld("ot", "Overtime fee ($)")}
        {fld("otMin", "Overtime block (min)")}
        {fld("late", "Late-cancel fee ($)")}
        {fld("free", "Free-cancel days")}
      </div>
    </Drawer>
  );
}

function BlockDrawer({ spaceId, onClose }: { spaceId: string; onClose: () => void }) {
  const { state, act } = useAdmin();
  const s = state.spaces.find((x) => x.id === spaceId)!;
  const [date, setDate] = useState(addDays(state.todayIso, 1));
  const [reason, setReason] = useState("");
  const affected = state.bookings.filter((b) => b.spaceId === spaceId && b.dateIso === date && ["requested", "pending_approval", "approved"].includes(b.status));
  const save = () => {
    const res = act((st, c) => blockDate(st, c, spaceId, date, reason));
    if (res.ok) onClose();
  };
  return (
    <Drawer open onClose={onClose} eyebrow={s.name} title="Block a date" footer={<><button className="abtn ghost sm" type="button" onClick={onClose}>Cancel</button><button className="abtn sm" type="button" onClick={save}>Block date</button></>}>
      <Field label="Date"><input type="date" min={state.todayIso} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      <Field label="Reason"><input value={reason} maxLength={100} placeholder="e.g. Floor refinishing" onChange={(e) => setReason(e.target.value)} /></Field>
      {affected.length ? <Alert tone="warn" title={`${affected.length} booking${affected.length === 1 ? "" : "s"} that day`}>They are not cancelled automatically; review them in Bookings.</Alert> : null}
    </Drawer>
  );
}

/* ================= outbox ================= */

export function OutboxView() {
  const { state, can, act } = useAdmin();
  const q = useQuery();
  const open = state.outbox.find((m) => m.id === q.get("open"));
  const edit = can("edit");
  return (
    <>
      <PageHead eyebrow="System" title="Outbox" lead="Every e-mail and notification the panel would send. In this demo nothing leaves the browser: “sent” means simulated." />
      <section className="card p0">
        <div className="tw">
          <table className="tbl">
            <thead><tr><th>Date</th><th>To</th><th>Subject</th><th>Source</th><th>Status</th><th /></tr></thead>
            <tbody>
              {state.outbox.map((m) => (
                <tr key={m.id}>
                  <td className="muted" style={{ whiteSpace: "nowrap" }}>{fmtStamp(m.createdIso)}</td>
                  <td>{m.to}</td>
                  <td className="w"><b>{m.subject}</b></td>
                  <td><span className="chip">{m.source}</span></td>
                  <td><Pill kind="outbox" status={m.status} /></td>
                  <td className="num">
                    <span className="row" style={{ gap: 6, justifyContent: "flex-end", flexWrap: "nowrap" }}>
                      <button className="rc" type="button" onClick={() => q.set({ open: m.id })}>View</button>
                      {m.status === "failed" ? <button className="rc" type="button" disabled={!edit} title={capTitle("edit", edit)} onClick={() => act((s, c) => resendMessage(s, c, m.id))}>Resend</button> : null}
                    </span>
                  </td>
                </tr>
              ))}
              {!state.outbox.length ? <tr><td colSpan={6}><div className="empty">Nothing sent yet.</div></td></tr> : null}
            </tbody>
          </table>
        </div>
      </section>
      <Drawer open={!!open} onClose={() => q.set({ open: null })} eyebrow={open ? `${open.source} · ${open.id}` : ""} title={open?.subject ?? ""}>
        {open ? (
          <>
            <Kv rows={[["To", open.to], ["Created", fmtStamp(open.createdIso)], ["Status", <Pill key="s" kind="outbox" status={open.status} />], ["Attempts", open.attempts]]} />
            <pre className="body">{open.body}</pre>
            <Alert tone="info">Simulated message. No e-mail provider is connected.</Alert>
          </>
        ) : <span />}
      </Drawer>
    </>
  );
}

/* ================= audit ================= */

const ENTITIES: AuditEntity[] = ["payment", "request", "renewal", "announcement", "document", "resident", "rent", "feedback", "space", "building", "settings", "demo"];

export function AuditLogView() {
  const { state, scope } = useAdmin();
  const q = useQuery();
  const ef = q.get("entity");
  const page = Math.max(1, Number(q.get("page", "1")) || 1);
  const rows = state.audit.filter((a) => auditInScope(state, scope, a) && (!ef || a.entity === ef));
  const per = 50;
  const pages = Math.max(1, Math.ceil(rows.length / per));
  const shown = rows.slice((page - 1) * per, page * per);
  const exportCsv = () => downloadText("audit-log-demo.csv", toCsv(["when", "actor", "entity", "ref", "action", "change", "building"], rows.map((a) => [a.atIso, a.actor, a.entity, a.refId, a.action, a.change, a.buildingId])));
  return (
    <>
      <PageHead eyebrow="System" title="Audit log" lead="Who did what in this demo, and when — staff, simulated residents and the system. Kept in this browser only; Reset clears it.">
        <button className="abtn ghost sm" type="button" onClick={exportCsv}><Icon name="down" />Export CSV</button>
      </PageHead>
      <div className="filters">
        <select aria-label="Entity" value={ef} onChange={(e) => q.set({ entity: e.target.value || null, page: null })}>
          <option value="">All entities</option>
          {ENTITIES.map((e) => <option key={e} value={e}>{e}</option>)}
        </select>
        <span className="muted" style={{ fontSize: 13 }}>{rows.length} entries</span>
      </div>
      <section className="card p0">
        <div className="tw">
          <table className="tbl">
            <thead><tr><th>When</th><th>Actor</th><th>Entity</th><th>Action</th><th>Change</th><th>ID</th></tr></thead>
            <tbody>
              {shown.map((a) => (
                <tr key={a.id}>
                  <td className="muted" style={{ whiteSpace: "nowrap" }}>{fmtStamp(a.atIso)}</td>
                  <td><span className={`code ${auditDot(a)}`}>{a.actor}</span></td>
                  <td>{a.entity}</td>
                  <td className="w">{a.action}</td>
                  <td className="muted">{a.change ?? "—"}</td>
                  <td><span className="code">{a.refId}</span></td>
                </tr>
              ))}
              {!shown.length ? <tr><td colSpan={6}><div className="empty">No entries.</div></td></tr> : null}
            </tbody>
          </table>
        </div>
      </section>
      {pages > 1 ? (
        <div className="pager">
          <button className="rc" type="button" disabled={page <= 1} onClick={() => q.set({ page: String(page - 1) })}>Previous</button>
          <span className="muted">Page {page} of {pages}</span>
          <button className="rc" type="button" disabled={page >= pages} onClick={() => q.set({ page: String(page + 1) })}>Next</button>
        </div>
      ) : null}
    </>
  );
}

/* ================= settings ================= */

export function SettingsView() {
  const q = useQuery();
  const tab = (q.get("tab", "staff") as "staff" | "policies" | "payments" | "email") || "staff";
  return (
    <>
      <PageHead eyebrow="System" title="Settings" lead="Demo settings for this panel only. They don't change the resident portal or any real account." />
      <Tabs
        label="Settings"
        value={tab}
        onChange={(v) => q.set({ tab: v === "staff" ? null : v })}
        tabs={[{ value: "staff", label: "Staff users" }, { value: "policies", label: "Policies" }, { value: "payments", label: "Payments" }, { value: "email", label: "Email templates" }]}
      />
      {tab === "staff" ? <StaffTab /> : tab === "policies" ? <PoliciesTab /> : tab === "payments" ? <PaymentsTab /> : <TemplatesTab />}
    </>
  );
}

function StaffTab() {
  const { state, can, act } = useAdmin();
  const [inviting, setInviting] = useState(false);
  const sys = can("system");
  const label = (b: "all" | readonly string[]) => (b === "all" ? "All buildings" : b.map((id) => sel.building(state, id)?.name ?? id).join(", "));
  return (
    <>
      <Alert tone="warn" title="Demo list only">No accounts, invitations or permissions are created. The demo profiles on the sign-in screen are fixed and these restrictions can be bypassed in the browser.</Alert>
      <section className="card p0" style={{ marginTop: 12 }}>
        <div className="tw">
          <table className="tbl">
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Buildings</th><th>Active</th></tr></thead>
            <tbody>
              {state.staff.map((u) => (
                <tr key={u.id}>
                  <td><span className="awho"><span className="av">{sel.initials(u.name)}</span><span><b>{u.name}</b>{u.invitedIso ? <small>added {fmtShort(u.invitedIso)} (demo)</small> : null}</span></span></td>
                  <td>{u.email}</td>
                  <td><Tone tone={u.role === "admin" ? "brass" : u.role === "manager" ? "info" : "neutral"}>{u.role}</Tone></td>
                  <td>{label(u.buildings)}</td>
                  <td><Toggle on={u.active} label={`${u.name} active`} disabled={!sys} title={capTitle("system", sys)} onClick={() => act((s, c) => toggleStaffUser(s, c, u.id))} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <div className="row" style={{ marginTop: 12 }}>
        <button className="abtn sm" type="button" disabled={!sys} title={capTitle("system", sys)} onClick={() => setInviting(true)}><Icon name="plus" />Add staff entry (demo)</button>
      </div>
      {inviting ? <InviteDrawer onClose={() => setInviting(false)} /> : null}
    </>
  );
}

function InviteDrawer({ onClose }: { onClose: () => void }) {
  const { state, act } = useAdmin();
  const blds = state.buildings.filter((b) => !b.inDevelopment);
  const [f, setF] = useState({ name: "", email: "", role: "staff" as StaffRole, all: false, buildings: [] as string[] });
  const save = () => {
    const res = act((s, c) => inviteStaffUser(s, c, { name: f.name, email: f.email, role: f.role, buildings: f.all ? "all" : f.buildings }));
    if (res.ok) onClose();
  };
  return (
    <Drawer open onClose={onClose} eyebrow="Settings · demo" title="Add staff entry" footer={<><button className="abtn ghost sm" type="button" onClick={onClose}>Cancel</button><button className="abtn sm" type="button" onClick={save}>Add entry</button></>}>
      <Alert tone="info">Adds a row to this demo list and one simulated Outbox message. It does not create a login.</Alert>
      <Field label="Name"><input value={f.name} maxLength={60} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      <Field label="E-mail" hint="Must end in @jaygroupny.com"><input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
      <Field label="Role">
        <select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as StaffRole })}>
          <option value="admin">admin</option><option value="manager">manager</option><option value="staff">staff</option><option value="readonly">readonly</option>
        </select>
      </Field>
      <div className="checks">
        <label><input type="checkbox" checked={f.all} onChange={(e) => setF({ ...f, all: e.target.checked })} />All buildings</label>
        {!f.all ? blds.map((b) => <label key={b.id}><input type="checkbox" checked={f.buildings.includes(b.id)} onChange={(e) => setF({ ...f, buildings: e.target.checked ? [...f.buildings, b.id] : f.buildings.filter((x) => x !== b.id) })} />{b.name}</label>) : null}
      </div>
    </Drawer>
  );
}

const POLICY_FIELDS: { key: keyof Policies; label: string; money?: boolean; note?: string }[] = [
  { key: "bookingApprovalDays", label: "Booking approval window (days)", note: "TODO(client): confirm with the company" },
  { key: "lateFeeCents", label: "Late fee ($)", money: true, note: "TODO(client): confirm; NY caps late fees at $50 or 5% of rent" },
  { key: "lateFeeGraceDays", label: "Late fee after day" },
  { key: "keySlaBusinessDays", label: "Key pickup SLA (business days)" },
  { key: "keyPriceCents", label: "Price per key ($)", money: true },
  { key: "maxKeysPerRequest", label: "Max keys per request" },
  { key: "renewalLeadDays", label: "Offer renewals (days before lease end)" },
];

function PoliciesTab() {
  const { state, can, act } = useAdmin();
  const sys = can("system");
  const [f, setF] = useState<Record<keyof Policies, string>>(() => Object.fromEntries(POLICY_FIELDS.map((p) => [p.key, p.money ? dollars(state.policies[p.key]) : String(state.policies[p.key])])) as Record<keyof Policies, string>);
  const save = () => {
    const patch = Object.fromEntries(POLICY_FIELDS.map((p) => [p.key, p.money ? toCents(f[p.key]) : Number(f[p.key])])) as unknown as Policies;
    act((s, c) => savePolicies(s, c, patch));
  };
  return (
    <Card>
      <div className="fgrid">
        {POLICY_FIELDS.map((p) => (
          <Field key={p.key} label={p.label} hint={p.note}>
            <input inputMode="decimal" value={f[p.key]} disabled={!sys} onChange={(e) => setF({ ...f, [p.key]: e.target.value })} />
          </Field>
        ))}
      </div>
      <p className="note">These values drive the demo only (late-fee check, key SLA, hold window, renewal pipeline). The resident portal keeps its own rules.</p>
      <div className="row end" style={{ marginTop: 14 }}>
        <button className="abtn sm" type="button" disabled={!sys} title={capTitle("system", sys)} onClick={save}>Save policies</button>
      </div>
    </Card>
  );
}

function PaymentsTab() {
  return (
    <Card>
      <Kv
        rows={[
          ["Mode in this panel", <Tone key="m" tone="warn">simulated</Tone>],
          ["Payment provider", "Not connected · this panel never reads payment keys or environment variables"],
          ["Card payments shown", "Fictional fixtures (ids like cs_demo_… / pi_demo_…)"],
          ["Refunds, holds, disputes", "Simulated state changes only; no money moves"],
          ["Rent collection", "External system (TODO(client): confirm) · this ledger is a demo mirror"],
        ]}
      />
      <Alert tone="info">The resident portal&apos;s payment configuration is untouched and is not used by /admin.</Alert>
    </Card>
  );
}

function TemplatesTab() {
  const { state, can } = useAdmin();
  const [editing, setEditing] = useState<string | null>(null);
  const sys = can("system");
  return (
    <>
      <Card>
        <div className="stack" style={{ gap: 10 }}>
          {state.templates.map((t) => (
            <div key={t.id} className="row" style={{ justifyContent: "space-between", border: "1px solid var(--line)", borderRadius: 10, padding: "12px 14px" }}>
              <span><Icon name="mail" /> <b>{t.name}</b> <span className="muted">· {t.subject}</span></span>
              <button className="rc" type="button" disabled={!sys} title={capTitle("system", sys)} onClick={() => setEditing(t.id)}>Edit</button>
            </div>
          ))}
        </div>
        <p className="note">Variables like {"{resident}"} or {"{date}"} are filled in when the demo writes to the Outbox.</p>
      </Card>
      {editing ? <TemplateDrawer key={editing} id={editing} onClose={() => setEditing(null)} /> : null}
    </>
  );
}

function TemplateDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const { state, act } = useAdmin();
  const t = state.templates.find((x) => x.id === id)!;
  const [subject, setSubject] = useState(t.subject);
  const [body, setBody] = useState(t.body);
  const save = () => {
    const res = act((s, c) => saveTemplate(s, c, id, subject, body));
    if (res.ok) onClose();
  };
  return (
    <Drawer open onClose={onClose} eyebrow="Email template" title={t.name} footer={<><button className="abtn ghost sm" type="button" onClick={onClose}>Cancel</button><button className="abtn sm" type="button" onClick={save}>Save template</button></>}>
      <Field label="Subject"><input value={subject} maxLength={120} onChange={(e) => setSubject(e.target.value)} /></Field>
      <Field label="Body"><textarea rows={10} value={body} maxLength={4000} onChange={(e) => setBody(e.target.value)} /></Field>
    </Drawer>
  );
}

/* ================= demo tools ================= */

export function DemoToolsView() {
  const { state, can, act, ask, toast } = useAdmin();
  const demo = can("demo");
  const [date, setDate] = useState(addDays(state.todayIso, 1));
  const t = capTitle("demo", demo);
  const tools: { title: string; body: string; label: string; run: () => void; edit?: boolean }[] = [
    {
      title: "Reset all demo data",
      body: "Back to the seeded state: data, counters, audit log, Outbox and in-memory uploads. The resident portal is not touched.",
      label: "Reset",
      run: async () => {
        if (await ask({ title: "Reset the demo?", body: "Every change made in this panel is lost.", confirmLabel: "Reset", tone: "danger" })) {
          adminStore.reset();
          toast("Demo data reset");
        }
      },
    },
    { title: "Expire holds now", body: "Declines every booking whose card hold passed its approval deadline (simulated release).", label: "Run", run: () => act((s, c) => releaseExpiredHolds(s, c)), edit: true },
    { title: "Generate 5 requests", body: "Adds bookings, key requests and feedback (one anonymous) at The Fleet Brooklyn.", label: "Generate", run: () => act((s, c) => generateDemoRequests(s, c)) },
    { title: "Simulate a dispute", body: "Marks a captured booking payment as disputed so the Card payments flow can be reviewed.", label: "Simulate", run: () => act((s, c) => simulateDispute(s, c)) },
  ];
  return (
    <>
      <PageHead eyebrow="System" title="Demo tools" lead="Walk through flows end to end. Everything here changes only this browser's demo data." />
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
            <button className="abtn ghost sm" type="button" disabled={!demo} title={t} onClick={() => act((s, c) => advanceDemoClock(s, c, 1))}>+1 day</button>
            <button className="abtn ghost sm" type="button" disabled={!demo} title={t} onClick={() => act((s, c) => advanceDemoClock(s, c, 7))}>+1 week</button>
            <input className="rc" type="date" aria-label="Demo date" min={addDays(state.todayIso, 1)} value={date} onChange={(e) => setDate(e.target.value)} style={{ minHeight: 40 }} />
            <button className="abtn sm" type="button" disabled={!demo} title={t} onClick={() => act((s, c) => setDemoDate(s, c, date))}>Set date</button>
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
