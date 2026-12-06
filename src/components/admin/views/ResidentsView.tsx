"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAdmin } from "@/components/admin/AdminProvider";
import { useQuery } from "@/components/admin/hooks";
import { Icon } from "@/components/admin/icons";
import { Alert, Drawer, Field, PageHead, Pill, Tone, capTitle } from "@/components/admin/ui";
import { addResident, importResidents, type NewResidentInput } from "@/lib/admin/commands";
import { IMPORT_SAMPLE_CSV } from "@/lib/data/admin-demo";
import { downloadText, toCsv, validateImport, type ImportRow } from "@/lib/admin/files";
import * as sel from "@/lib/admin/selectors";
import { fmtDate, fmtShort } from "@/lib/admin/time";

function StatusPill({ row }: { row: sel.ResidentRow }) {
  if (row.resident.portal === "invited") return <Tone tone="brass">Invited</Tone>;
  if (row.resident.portal === "disabled") return <Tone tone="neutral">Portal disabled</Tone>;
  if (row.lease.status === "active") return <Tone tone="ok">Active</Tone>;
  if (row.lease.status === "notice" || row.lease.status === "moving_out") return <Tone tone="warn">Notice given</Tone>;
  return <Tone tone="neutral">Former</Tone>;
}

export function ResidentsView() {
  const { state, scope, can } = useAdmin();
  const router = useRouter();
  const q = useQuery();
  const [drawer, setDrawer] = useState<"add" | "import" | null>(null);
  const filters: sel.ResidentFilters = {
    q: q.get("q"),
    status: q.get("status") as sel.ResidentFilters["status"],
    balance: q.get("balance") as sel.ResidentFilters["balance"],
    autopay: q.get("autopay") as sel.ResidentFilters["autopay"],
  };
  const rows = sel.residentRows(state, scope, filters);
  const money = can("money");
  const edit = can("edit");
  const where = scope.selected === "all" ? " across your buildings" : ` at ${sel.building(state, scope.selected)?.name}`;

  const exportCsv = () => {
    const header = ["building", "unit", "primary_resident", "co_residents", "email", "phone", "account_number", "lease_start", "lease_end", "monthly_rent", ...(money ? ["balance"] : []), "autopay", "portal"];
    const data = rows.map((r) => [
      r.building.name,
      r.unit,
      r.resident.fullName,
      r.co.map((c) => c.fullName).join("; "),
      r.resident.email,
      r.resident.phone,
      r.lease.accountNumber,
      r.lease.startIso,
      r.lease.endIso,
      (r.lease.rentCents / 100).toFixed(2),
      ...(money ? [(r.balance / 100).toFixed(2)] : []),
      r.lease.autopay ? "on" : "off",
      r.resident.portal,
    ]);
    downloadText(`residents-demo-${state.todayIso}.csv`, toCsv(header, data));
  };

  return (
    <>
      <PageHead eyebrow="People" title="Residents" lead={`${rows.length} household${rows.length === 1 ? "" : "s"}${where}.`}>
        <button className="abtn ghost sm" type="button" onClick={exportCsv}>
          <Icon name="down" />
          Export CSV
        </button>
        <button className="abtn ghost sm" type="button" disabled={!edit} title={capTitle("edit", edit)} onClick={() => setDrawer("import")}>
          <Icon name="up" />
          Import CSV
        </button>
        <button className="abtn sm" type="button" disabled={!edit} title={capTitle("edit", edit)} onClick={() => setDrawer("add")}>
          <Icon name="plus" />
          Add resident
        </button>
      </PageHead>
      <div className="filters">
        <input type="search" aria-label="Search residents" placeholder="Name, email, unit or account (JG-…)" value={filters.q} onChange={(e) => q.set({ q: e.target.value })} />
        <select aria-label="Status" value={filters.status} onChange={(e) => q.set({ status: e.target.value })}>
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="notice">Notice given</option>
          <option value="invited">Invited</option>
          <option value="former">Former</option>
        </select>
        {money ? (
          <select aria-label="Balance" value={filters.balance} onChange={(e) => q.set({ balance: e.target.value })}>
            <option value="">Any balance</option>
            <option value="ok">Up to date</option>
            <option value="due">Balance due</option>
          </select>
        ) : null}
        <select aria-label="Autopay" value={filters.autopay} onChange={(e) => q.set({ autopay: e.target.value })}>
          <option value="">Autopay any</option>
          <option value="true">Autopay on</option>
          <option value="false">Autopay off</option>
        </select>
        {filters.q || filters.status || filters.balance || filters.autopay ? (
          <button type="button" className="link" onClick={() => q.set({ q: null, status: null, balance: null, autopay: null })}>
            Clear filters
          </button>
        ) : null}
      </div>
      <section className="card p0">
        <div className="tw">
          <table className="tbl">
            <thead>
              <tr>
                <th>Resident</th>
                <th>Building · unit</th>
                <th>Status</th>
                <th className="num">Rent</th>
                {money ? <th className="num">Balance</th> : null}
                <th>Autopay</th>
                <th>Lease ends</th>
                <th>Renewal</th>
                <th>Last portal visit</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.resident.id}
                  className="click"
                  tabIndex={0}
                  onClick={() => router.push(`/admin/residents/${r.resident.id}`)}
                  onKeyDown={(e) => e.key === "Enter" && router.push(`/admin/residents/${r.resident.id}`)}
                >
                  <td>
                    <span className="awho">
                      <span className="av">{sel.initials(r.resident.fullName)}</span>
                      <span>
                        <b>{r.resident.fullName}</b>
                        <small>{r.co.length ? `+ ${r.co.map((c) => c.fullName).join(", ")}` : (r.resident.email ?? "No e-mail")}</small>
                      </span>
                    </span>
                  </td>
                  <td>
                    {r.building.name} · <b>{r.unit}</b>
                  </td>
                  <td>
                    <StatusPill row={r} />
                  </td>
                  <td className="num">{sel.money(r.lease.rentCents, false)}</td>
                  {money ? <td className={`num${r.balance ? " neg" : ""}`}>{sel.money(r.balance, false)}</td> : null}
                  <td>{r.lease.autopay ? <Tone tone="ok">On</Tone> : <Tone tone="neutral">Off</Tone>}</td>
                  <td>{fmtDate(r.lease.endIso)}</td>
                  <td>{r.renewal ? <Pill kind="renewal" status={r.renewal.offer.stage} vars={sel.renewalVars(r.renewal)} /> : <span className="muted">—</span>}</td>
                  <td className="muted">{r.resident.lastVisitIso ? fmtShort(r.resident.lastVisitIso) : "Never"}</td>
                </tr>
              ))}
              {!rows.length ? (
                <tr>
                  <td colSpan={9}>
                    <div className="empty">No residents match these filters.</div>
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
      <AddResidentDrawer open={drawer === "add"} onClose={() => setDrawer(null)} />
      <ImportDrawer open={drawer === "import"} onClose={() => setDrawer(null)} />
    </>
  );
}

function AddResidentDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, profile, act } = useAdmin();
  const router = useRouter();
  const buildings = sel.profileBuildings(state, profile).filter((b) => !b.inDevelopment);
  const blank = {
    buildingId: buildings[0]?.id ?? "",
    unitLabel: "",
    fullName: "",
    email: "",
    phone: "",
    leaseStartIso: state.todayIso,
    leaseEndIso: "",
    rent: "",
    accountNumber: "",
    coResidentName: "",
    coResidentEmail: "",
  };
  const [f, setF] = useState(blank);
  const vacant = state.units.filter((u) => u.buildingId === f.buildingId && u.status === "vacant");
  const set = (k: keyof typeof blank) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const save = () => {
    const input: NewResidentInput = { ...f, rentCents: Math.round(Number(f.rent) * 100) };
    const res = act((s, c) => addResident(s, c, input));
    if (res.ok) {
      setF(blank);
      onClose();
      if (res.value) router.push(`/admin/residents/${res.value}`);
    }
  };
  return (
    <Drawer
      open={open}
      onClose={onClose}
      eyebrow="People"
      title="Add resident"
      footer={
        <>
          <button className="abtn ghost sm" type="button" onClick={onClose}>Cancel</button>
          <button className="abtn sm" type="button" onClick={save}>Add & send invite</button>
        </>
      }
    >
      <Alert tone="info">Creates a demo lease and queues a simulated portal invite in the Outbox. No account is created in the real resident portal.</Alert>
      <div className="fgrid">
        <Field label="Building">
          <select value={f.buildingId} onChange={set("buildingId")}>
            {buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </Field>
        <Field label="Unit" hint={vacant.length ? `Vacant: ${vacant.map((u) => u.label).join(", ")}` : "No vacant sample units"}>
          <input value={f.unitLabel} onChange={set("unitLabel")} placeholder="e.g. 4B" />
        </Field>
        <Field label="Full name"><input value={f.fullName} onChange={set("fullName")} /></Field>
        <Field label="E-mail"><input type="email" value={f.email} onChange={set("email")} placeholder="name@example.com" /></Field>
        <Field label="Phone"><input value={f.phone} onChange={set("phone")} /></Field>
        <Field label="Account number"><input value={f.accountNumber} onChange={set("accountNumber")} placeholder="JG-105000" /></Field>
        <Field label="Lease start"><input type="date" value={f.leaseStartIso} onChange={set("leaseStartIso")} /></Field>
        <Field label="Lease end"><input type="date" value={f.leaseEndIso} onChange={set("leaseEndIso")} /></Field>
        <Field label="Monthly rent ($)"><input inputMode="decimal" value={f.rent} onChange={set("rent")} placeholder="3200" /></Field>
      </div>
      <p className="lbl" style={{ marginTop: 6 }}>Co-resident (optional)</p>
      <div className="fgrid">
        <Field label="Name"><input value={f.coResidentName} onChange={set("coResidentName")} /></Field>
        <Field label="E-mail"><input type="email" value={f.coResidentEmail} onChange={set("coResidentEmail")} /></Field>
      </div>
    </Drawer>
  );
}

function ImportDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, act } = useAdmin();
  const [rows, setRows] = useState<ImportRow[] | null>(null);
  const [headerError, setHeaderError] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const load = (text: string, name: string) => {
    const res = validateImport(text, state.buildings);
    setRows(res.rows);
    setHeaderError(res.headerError);
    setFileName(name);
  };
  const valid = rows?.filter((r) => r.input) ?? [];
  const close = () => {
    setRows(null);
    setHeaderError(null);
    setFileName("");
    onClose();
  };
  const run = () => {
    const res = act((s, c) => importResidents(s, c, valid.map((r) => r.input!)));
    if (res.ok) close();
  };
  return (
    <Drawer
      open={open}
      onClose={close}
      eyebrow="People"
      title="Import residents (CSV)"
      footer={
        <>
          <button className="abtn ghost sm" type="button" onClick={close}>Cancel</button>
          <button className="abtn sm" type="button" disabled={!valid.length} onClick={run}>
            Import {valid.length} valid row{valid.length === 1 ? "" : "s"}
          </button>
        </>
      }
    >
      <p className="muted">
        Required columns: building, unit, first_name, last_name, email, phone, lease_start, lease_end, monthly_rent, account_number, is_primary. Rows are validated before anything is saved; invalid rows are skipped.
      </p>
      <div className="drop">
        <input
          type="file"
          accept=".csv,text/csv"
          aria-label="CSV file"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (file) load(await file.text(), file.name);
          }}
        />
        <p style={{ margin: "8px 0 0" }}>
          or{" "}
          <button type="button" className="link" onClick={() => load(IMPORT_SAMPLE_CSV, "sample.csv")}>
            use the sample file
          </button>{" "}
          (includes invalid rows on purpose)
        </p>
      </div>
      {headerError ? <Alert tone="err" title="Can't read this file">{headerError}</Alert> : null}
      {rows ? (
        <>
          <p className="lbl">Validation report · {fileName}</p>
          <div className="tw">
            <table className="tbl">
              <thead>
                <tr><th>Line</th><th>Resident</th><th>Result</th></tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.line}>
                    <td>{r.line}</td>
                    <td>{`${r.raw.first_name ?? ""} ${r.raw.last_name ?? ""}`.trim() || "—"}<br /><small className="muted">{r.raw.building} · {r.raw.unit}</small></td>
                    <td className="w">{r.input ? <Tone tone="ok">Ready</Tone> : <span style={{ color: "var(--err)", fontSize: 12.5 }}>{r.errors.join(" · ")}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="note">Rows that pass this check can still be rejected on import (for example a unit that is not vacant or an e-mail already on file).</p>
        </>
      ) : null}
    </Drawer>
  );
}
