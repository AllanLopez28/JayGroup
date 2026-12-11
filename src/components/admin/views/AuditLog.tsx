"use client";

import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Dropdown } from "primereact/dropdown";
import { IconField } from "primereact/iconfield";
import { InputIcon } from "primereact/inputicon";
import { InputText } from "primereact/inputtext";
import { SelectButton } from "primereact/selectbutton";
import { useAdmin } from "@/components/admin/AdminProvider";
import { useQuery } from "@/components/admin/hooks";
import { PageHead } from "@/components/admin/ui";
import { auditInScope } from "@/components/admin/views/OverviewView";
import { PrimeIcon } from "@/components/ui/PrimeIcon";
import { downloadText, toCsv } from "@/lib/admin/files";
import { fmtLongDay, fmtStamp } from "@/lib/admin/time";
import type { AdminAuditEntry, AuditEntity } from "@/lib/admin/types";

const ENTITIES: AuditEntity[] = ["payment", "request", "renewal", "announcement", "document", "resident", "rent", "feedback", "space", "building", "settings", "demo", "session"];
const PER = 30;

type Kind = "staff" | "resident" | "system";
const kindOf = (a: AdminAuditEntry): Kind => (a.actor.startsWith("staff") ? "staff" : a.actor.startsWith("resident") ? "resident" : "system");
const KIND_ICON: Record<Kind, string> = { staff: "user", resident: "home", system: "cog" };
const actorName = (a: AdminAuditEntry) => {
  const [pre, rest] = a.actor.split(":");
  return kindOf(a) === "system" ? a.actor : (rest ?? pre ?? a.actor);
};
const dayOf = (iso: string) => iso.slice(0, 10);
const timeOf = (iso: string) => fmtStamp(iso).split(", ").slice(1).join(", ") || "—";

function Change({ text }: { text: string | null }) {
  if (!text) return <span className="al-none">—</span>;
  const parts = text.split("→").map((s) => s.trim());
  if (parts.length !== 2) return <span className="al-change-t">{text}</span>;
  return (
    <span className="al-change">
      <code>{parts[0]}</code>
      <PrimeIcon icon="arrow-right" />
      <code className="is-to">{parts[1]}</code>
    </span>
  );
}

export function AuditLogView() {
  const { state, scope } = useAdmin();
  const q = useQuery();
  const entity = q.get("entity");
  const who = q.get("who", "all");
  const search = q.get("q");
  const term = search.trim().toLowerCase();

  const inScope = state.audit.filter((a) => auditInScope(state, scope, a));
  const rows = inScope
    .filter((a) => !entity || a.entity === entity)
    .filter((a) => who === "all" || kindOf(a) === who)
    .filter((a) => !term || [a.action, a.actor, a.refId, a.change ?? ""].some((s) => s.toLowerCase().includes(term)));
  const pages = Math.max(1, Math.ceil(rows.length / PER));
  const page = Math.min(pages, Math.max(1, Number(q.get("page", "1")) || 1));
  const shown = rows.slice((page - 1) * PER, page * PER).map((a) => ({ ...a, day: dayOf(a.atIso) }));

  const whoOptions = (["all", "staff", "resident", "system"] as const).map((k) => ({
    value: k,
    label: k === "all" ? "All" : k === "staff" ? "Staff" : k === "resident" ? "Residents" : "System",
    n: k === "all" ? inScope.length : inScope.filter((a) => kindOf(a) === k).length,
  }));
  const exportCsv = () => downloadText("audit-log-demo.csv", toCsv(["when", "actor", "entity", "ref", "action", "change", "building"], rows.map((a) => [a.atIso, a.actor, a.entity, a.refId, a.action, a.change, a.buildingId])));

  return (
    <div className="an al">
      <PageHead eyebrow="System" title="Audit log" lead="Who did what in this demo, and when — staff, simulated residents and the system. Saved in the shared demo database; Reset demo clears it.">
        <Button className="an-btn ghost" label="Export CSV" icon="pi pi-download" rounded disabled={!rows.length} onClick={exportCsv} />
      </PageHead>

      <section className="an-main" aria-label="Audit entries">
        <div className="an-bar">
          <SelectButton
            className="an-filter"
            value={who}
            options={whoOptions}
            optionValue="value"
            allowEmpty={false}
            itemTemplate={(o: (typeof whoOptions)[number]) => (
              <span>
                {o.label} <em>{o.n}</em>
              </span>
            )}
            onChange={(e) => q.set({ who: e.value === "all" ? null : (e.value as string), page: null })}
          />
          <Dropdown
            className="al-dd"
            panelClassName="xk-dd-panel an-dd-panel"
            value={entity || null}
            options={ENTITIES.map((e) => ({ label: e[0]!.toUpperCase() + e.slice(1), value: e }))}
            placeholder="All entities"
            showClear
            aria-label="Entity"
            onChange={(e) => q.set({ entity: (e.value as string) || null, page: null })}
          />
          <IconField iconPosition="left" className="an-search">
            <InputIcon className="pi pi-search" />
            <InputText value={search} placeholder="Search action, actor or ID" aria-label="Search audit log" onChange={(e) => q.set({ q: e.target.value || null, page: null })} />
          </IconField>
          <span className="al-count">
            <b>{rows.length}</b> entries
          </span>
        </div>

        <DataTable
          className="an-table al-table"
          value={shown}
          dataKey="id"
          rowGroupMode="subheader"
          groupRowsBy="day"
          rowGroupHeaderTemplate={(r: { day: string }) => <span className="al-day">{fmtLongDay(r.day)}</span>}
          emptyMessage={
            <div className="an-empty">
              <PrimeIcon icon="history" />
              <span>No entries.</span>
            </div>
          }
        >
          <Column header="Time" style={{ width: 96 }} body={(a: AdminAuditEntry) => <span className="al-time">{timeOf(a.atIso)}</span>} />
          <Column
            header="Actor"
            style={{ width: 190 }}
            body={(a: AdminAuditEntry) => {
              const k = kindOf(a);
              return (
                <span className={`al-actor k-${k}`}>
                  <span className="al-av">
                    <PrimeIcon icon={KIND_ICON[k]} />
                  </span>
                  <span>
                    <b>{actorName(a)}</b>
                    <small>{k}</small>
                  </span>
                </span>
              );
            }}
          />
          <Column
            header="Action"
            body={(a: AdminAuditEntry) => (
              <span className="al-action">
                <b>{a.action}</b>
                <small>
                  {a.entity} · <code>{a.refId}</code>
                </small>
              </span>
            )}
          />
          <Column header="Change" body={(a: AdminAuditEntry) => <Change text={a.change} />} />
        </DataTable>

        {pages > 1 ? (
          <div className="al-pager">
            <Button className="an-ib" icon="pi pi-chevron-left" rounded text aria-label="Previous page" disabled={page <= 1} onClick={() => q.set({ page: page - 1 <= 1 ? null : String(page - 1) })} />
            <span>
              Page <b>{page}</b> of {pages}
            </span>
            <Button className="an-ib" icon="pi pi-chevron-right" rounded text aria-label="Next page" disabled={page >= pages} onClick={() => q.set({ page: String(page + 1) })} />
          </div>
        ) : null}
      </section>
    </div>
  );
}
