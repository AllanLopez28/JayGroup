"use client";

import { useState } from "react";
import { Avatar } from "primereact/avatar";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { InputNumber } from "primereact/inputnumber";
import { InputSwitch } from "primereact/inputswitch";
import { InputText } from "primereact/inputtext";
import { InputTextarea } from "primereact/inputtextarea";
import { SelectButton } from "primereact/selectbutton";
import { Tag } from "primereact/tag";
import { useAdmin } from "@/components/admin/AdminProvider";
import { useQuery } from "@/components/admin/hooks";
import { Alert, Drawer, PageHead, capTitle } from "@/components/admin/ui";
import { PrimeIcon } from "@/components/ui/PrimeIcon";
import * as sel from "@/lib/admin/selectors";
import { fmtShort } from "@/lib/admin/time";
import type { Policies, StaffRole, StaffUser } from "@/lib/admin/types";

type Tab = "staff" | "policies" | "email";
const TABS: { value: Tab; label: string; icon: string }[] = [
  { value: "staff", label: "Staff users", icon: "users" },
  { value: "policies", label: "Policies", icon: "sliders-h" },
  { value: "email", label: "Email templates", icon: "envelope" },
];

export function SettingsView() {
  const q = useQuery();
  const raw = q.get("tab", "staff");
  const tab: Tab = raw === "policies" || raw === "email" ? raw : "staff";
  return (
    <div className="an st">
      <PageHead eyebrow="System" title="Settings" lead="Demo settings for this panel only. They don't change the resident portal or any real account." />
      <SelectButton
        className="an-filter st-tabs"
        value={tab}
        options={TABS}
        optionValue="value"
        allowEmpty={false}
        itemTemplate={(o: (typeof TABS)[number]) => (
          <span>
            <PrimeIcon icon={o.icon} /> {o.label}
          </span>
        )}
        onChange={(e) => q.set({ tab: e.value === "staff" ? null : (e.value as string) })}
      />
      {tab === "staff" ? <StaffTab /> : tab === "policies" ? <PoliciesTab /> : <TemplatesTab />}
    </div>
  );
}

/* ---------------- staff ---------------- */

const ROLE_HINT: Record<StaffRole, string> = {
  admin: "Everything, including settings and demo tools",
  manager: "Edit, approve, refund, keys, renewals and announcements",
  staff: "Front desk: manage keys only",
  readonly: "Can look, can't change anything",
};

function StaffTab() {
  const { state, can, act } = useAdmin();
  const [inviting, setInviting] = useState(false);
  const sys = can("system");
  const tip = capTitle("system", sys);
  const label = (b: "all" | readonly string[]) => (b === "all" ? "All buildings" : b.map((id) => sel.building(state, id)?.name ?? id).join(", "));
  const active = state.staff.filter((u) => u.active).length;

  return (
    <section className="an-main st-panel" aria-label="Staff users">
      <div className="an-bar">
        <span className="st-count">
          <b>{state.staff.length}</b> people · {active} active
        </span>
        <Button className="an-btn" label="Add staff entry" icon="pi pi-plus" rounded disabled={!sys} tooltip={tip} tooltipOptions={{ position: "top", showOnDisabled: true }} onClick={() => setInviting(true)} />
      </div>
      <p className="st-note">
        <PrimeIcon icon="info-circle" /> Demo list only: no accounts, invitations or permissions are created. The sign-in profiles are fixed, and the server checks each profile&apos;s role and buildings on every action.
      </p>
      <DataTable className="an-table" value={state.staff} dataKey="id" rowHover rowClassName={(u: StaffUser) => (u.active ? "" : "is-off")}>
        <Column
          header="Name"
          body={(u: StaffUser) => (
            <span className="st-who">
              <Avatar label={sel.initials(u.name)} shape="circle" aria-hidden />
              <span>
                <b>{u.name}</b>
                <small>{u.email}</small>
              </span>
            </span>
          )}
        />
        <Column header="Role" body={(u: StaffUser) => <Tag value={u.role} className={`st-role r-${u.role}`} title={ROLE_HINT[u.role]} />} />
        <Column header="Buildings" body={(u: StaffUser) => <span className="st-blds">{label(u.buildings)}</span>} />
        <Column header="Added" body={(u: StaffUser) => <span className="st-muted">{u.invitedIso ? `${fmtShort(u.invitedIso)} · demo` : "—"}</span>} />
        <Column
          header="Active"
          style={{ width: 90 }}
          body={(u: StaffUser) => (
            <span title={tip}>
              <InputSwitch checked={u.active} disabled={!sys} aria-label={`${u.name} active`} onChange={() => act("toggleStaffUser", u.id)} />
            </span>
          )}
        />
      </DataTable>
      {inviting ? <InviteDrawer onClose={() => setInviting(false)} /> : null}
    </section>
  );
}

function InviteDrawer({ onClose }: { onClose: () => void }) {
  const { state, act } = useAdmin();
  const blds = state.buildings.filter((b) => !b.inDevelopment);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ name: "", email: "", role: "staff" as StaffRole, all: false, buildings: [] as string[] });
  const set = (patch: Partial<typeof f>) => setF((prev) => ({ ...prev, ...patch }));
  const emailOk = !f.email || /@jaygroupny\.com$/i.test(f.email.trim());
  const save = async () => {
    setBusy(true);
    const res = await act("inviteStaffUser", { name: f.name, email: f.email, role: f.role, buildings: f.all ? "all" : f.buildings });
    setBusy(false);
    if (res.ok) onClose();
  };
  return (
    <Drawer
      open
      onClose={onClose}
      eyebrow="Settings · demo"
      title="Add staff entry"
      footer={
        <span className="an dc-foot">
          <Button type="button" className="an-btn ghost" label="Cancel" rounded onClick={onClose} />
          <Button type="button" className="an-btn" label="Add entry" icon="pi pi-check" rounded loading={busy} disabled={busy} onClick={save} />
        </span>
      }
    >
      <div className="an ae sp-form">
        <Alert tone="info">Adds a row to this demo list and one simulated Outbox message. It does not create a login.</Alert>
        <div className="ae-field">
          <span className="ae-label">
            <label htmlFor="st-name">Name</label>
            <small>{f.name.length}/60</small>
          </span>
          <InputText id="st-name" className="ae-input" value={f.name} maxLength={60} onChange={(e) => set({ name: e.target.value })} />
        </div>
        <div className="ae-field">
          <span className="ae-label">
            <label htmlFor="st-email">E-mail</label>
          </span>
          <InputText id="st-email" type="email" className="ae-input" value={f.email} placeholder="name@jaygroupny.com" invalid={!emailOk} aria-describedby="st-email-h" onChange={(e) => set({ email: e.target.value })} />
          <small id="st-email-h" className={`ae-hint${emailOk ? "" : " is-err"}`}>
            Must end in @jaygroupny.com
          </small>
        </div>
        <div className="ae-field">
          <span className="ae-label">
            <label>Role</label>
          </span>
          <SelectButton className="ae-seg" value={f.role} options={(["admin", "manager", "staff", "readonly"] as const).map((r) => ({ label: r[0]!.toUpperCase() + r.slice(1), value: r }))} allowEmpty={false} onChange={(e) => set({ role: e.value as StaffRole })} />
          <small className="ae-hint">{ROLE_HINT[f.role]}</small>
        </div>
        <div className={`ae-switch${f.all ? " is-on" : ""}`}>
          <label htmlFor="st-all" className="ae-switch-head">
            <span>
              <b>All buildings</b>
              <small>{f.all ? "Access to every building" : "Pick the buildings below"}</small>
            </span>
            <InputSwitch inputId="st-all" checked={f.all} onChange={(e) => set({ all: !!e.value })} />
          </label>
        </div>
        {!f.all ? (
          <div className="ae-field">
            <span className="ae-label">
              <label>Buildings</label>
            </span>
            <SelectButton
              className="ae-chips"
              multiple
              value={f.buildings}
              options={blds.map((b) => ({ label: b.name, value: b.id }))}
              itemTemplate={(o: { label: string; value: string }) => (
                <span>
                  <PrimeIcon icon={f.buildings.includes(o.value) ? "check" : "plus"} /> {o.label}
                </span>
              )}
              onChange={(e) => set({ buildings: (e.value as string[]) ?? [] })}
            />
          </div>
        ) : null}
      </div>
    </Drawer>
  );
}

/* ---------------- policies ---------------- */

type PolicyField = { key: keyof Policies; label: string; money?: boolean; suffix?: string; note?: string };
const POLICY_GROUPS: { title: string; icon: string; fields: PolicyField[] }[] = [
  { title: "Space bookings", icon: "calendar", fields: [{ key: "bookingApprovalDays", label: "Approval window", suffix: " days", note: "TODO(client): confirm with the company" }] },
  {
    title: "Rent",
    icon: "dollar",
    fields: [
      { key: "lateFeeCents", label: "Late fee", money: true, note: "TODO(client): confirm; NY caps late fees at $50 or 5% of rent" },
      { key: "lateFeeGraceDays", label: "Late fee after day", suffix: " days" },
    ],
  },
  {
    title: "Extra keys",
    icon: "key",
    fields: [
      { key: "keySlaBusinessDays", label: "Pickup SLA", suffix: " business days" },
      { key: "keyPriceCents", label: "Price per key", money: true },
      { key: "maxKeysPerRequest", label: "Max keys per request" },
    ],
  },
  { title: "Lease renewals", icon: "refresh", fields: [{ key: "renewalLeadDays", label: "Offer renewals", suffix: " days before end" }] },
];
const ALL_FIELDS = POLICY_GROUPS.flatMap((g) => g.fields);

function PoliciesTab() {
  const { state, can, act } = useAdmin();
  const sys = can("system");
  const toForm = (p: Policies) => Object.fromEntries(ALL_FIELDS.map((f) => [f.key, f.money ? p[f.key] / 100 : p[f.key]])) as Record<keyof Policies, number>;
  const [f, setF] = useState(() => toForm(state.policies));
  const [busy, setBusy] = useState(false);
  const saved = toForm(state.policies);
  const dirty = ALL_FIELDS.some((x) => f[x.key] !== saved[x.key]);
  const save = async () => {
    setBusy(true);
    const patch = Object.fromEntries(ALL_FIELDS.map((x) => [x.key, x.money ? Math.round(f[x.key] * 100) : f[x.key]])) as unknown as Policies;
    await act("savePolicies", patch);
    setBusy(false);
  };
  return (
    <section className="an-main st-panel" aria-label="Policies">
      <div className="st-groups">
        {POLICY_GROUPS.map((g) => (
          <div key={g.title} className="st-group">
            <h3>
              <PrimeIcon icon={g.icon} /> {g.title}
            </h3>
            <div className="st-fields">
              {g.fields.map((x) => (
                <div key={x.key} className="ae-field">
                  <span className="ae-label">
                    <label htmlFor={`pol-${x.key}`}>{x.label}</label>
                  </span>
                  <InputNumber
                    inputId={`pol-${x.key}`}
                    className="ae-num sp-money"
                    value={f[x.key]}
                    min={0}
                    disabled={!sys}
                    mode={x.money ? "currency" : "decimal"}
                    currency="USD"
                    locale="en-US"
                    suffix={x.suffix}
                    minFractionDigits={x.money ? 2 : 0}
                    maxFractionDigits={x.money ? 2 : 0}
                    onValueChange={(e) => setF((prev) => ({ ...prev, [x.key]: e.value ?? 0 }))}
                  />
                  {x.note ? <small className="ae-hint st-todo">{x.note}</small> : null}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <footer className="st-foot">
        <p>
          <PrimeIcon icon="info-circle" /> These values drive the demo only (late-fee check, key SLA, hold window, renewal pipeline). The resident portal keeps its own rules.
        </p>
        <span className="st-foot-act">
          {dirty ? <Button className="an-btn ghost" label="Discard" rounded onClick={() => setF(saved)} /> : null}
          <Button className="an-btn" label={dirty ? "Save policies" : "Saved"} icon={dirty ? "pi pi-check" : "pi pi-check-circle"} rounded loading={busy} disabled={!sys || !dirty || busy} tooltip={capTitle("system", sys)} tooltipOptions={{ position: "top", showOnDisabled: true }} onClick={save} />
        </span>
      </footer>
    </section>
  );
}

/* ---------------- templates ---------------- */

const varsIn = (s: string) => Array.from(new Set(s.match(/\{[a-zA-Z_]+\}/g) ?? []));

function TemplatesTab() {
  const { state, can } = useAdmin();
  const [editing, setEditing] = useState<string | null>(null);
  const sys = can("system");
  return (
    <section className="an-main st-panel" aria-label="Email templates">
      <ul className="st-tpls">
        {state.templates.map((t) => (
          <li key={t.id}>
            <span className="ob-ic">
              <PrimeIcon icon="envelope" />
            </span>
            <span className="st-tpl-t">
              <b>{t.name}</b>
              <small>{t.subject}</small>
            </span>
            <span className="st-vars">
              {varsIn(t.subject + t.body)
                .slice(0, 3)
                .map((v) => (
                  <code key={v}>{v}</code>
                ))}
            </span>
            <Button className="an-ib" icon="pi pi-pencil" rounded text aria-label={`Edit ${t.name}`} disabled={!sys} tooltip={sys ? "Edit template" : capTitle("system", sys)} tooltipOptions={{ position: "top", showOnDisabled: true }} onClick={() => setEditing(t.id)} />
          </li>
        ))}
      </ul>
      <p className="st-note st-note-b">
        <PrimeIcon icon="info-circle" /> Variables like <code>{"{resident}"}</code> or <code>{"{date}"}</code> are filled in when the demo writes to the Outbox.
      </p>
      {editing ? <TemplateDrawer key={editing} id={editing} onClose={() => setEditing(null)} /> : null}
    </section>
  );
}

function TemplateDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const { state, act } = useAdmin();
  const t = state.templates.find((x) => x.id === id)!;
  const [subject, setSubject] = useState(t.subject);
  const [body, setBody] = useState(t.body);
  const [busy, setBusy] = useState(false);
  const vars = varsIn(t.subject + t.body);
  const save = async () => {
    setBusy(true);
    const res = await act("saveTemplate", id, subject, body);
    setBusy(false);
    if (res.ok) onClose();
  };
  return (
    <Drawer
      open
      onClose={onClose}
      eyebrow="Email template"
      title={t.name}
      footer={
        <span className="an dc-foot">
          <Button type="button" className="an-btn ghost" label="Cancel" rounded onClick={onClose} />
          <Button type="button" className="an-btn" label="Save template" icon="pi pi-check" rounded loading={busy} disabled={busy || !subject.trim()} onClick={save} />
        </span>
      }
    >
      <div className="an ae sp-form">
        <div className="ae-field">
          <span className="ae-label">
            <label htmlFor="tp-subject">Subject</label>
            <small>{subject.length}/120</small>
          </span>
          <InputText id="tp-subject" className="ae-input" value={subject} maxLength={120} onChange={(e) => setSubject(e.target.value)} />
        </div>
        <div className="ae-field">
          <span className="ae-label">
            <label htmlFor="tp-body">Body</label>
            <small>{body.length}/4000</small>
          </span>
          <InputTextarea id="tp-body" className="ae-input ae-area st-body" value={body} rows={12} maxLength={4000} autoResize onChange={(e) => setBody(e.target.value)} />
        </div>
        {vars.length ? (
          <div className="st-varbox">
            <small>Variables in this template</small>
            <span className="st-vars">
              {vars.map((v) => (
                <code key={v}>{v}</code>
              ))}
            </span>
          </div>
        ) : null}
      </div>
    </Drawer>
  );
}
