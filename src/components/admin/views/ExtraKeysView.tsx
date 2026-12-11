"use client";

import type { MouseEvent } from "react";
import { useMemo } from "react";
import { Avatar } from "primereact/avatar";
import { Badge } from "primereact/badge";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Dropdown } from "primereact/dropdown";
import { IconField } from "primereact/iconfield";
import { InputIcon } from "primereact/inputicon";
import { InputText } from "primereact/inputtext";
import { ProgressBar } from "primereact/progressbar";
import { SelectButton } from "primereact/selectbutton";
import { Tag } from "primereact/tag";
import { useAdmin } from "@/components/admin/AdminProvider";
import { KeyDrawer } from "@/components/admin/drawers";
import { useQuery } from "@/components/admin/hooks";
import { PageHead, capTitle } from "@/components/admin/ui";
import { PrimeIcon } from "@/components/ui/PrimeIcon";
import * as sel from "@/lib/admin/selectors";
import { statusDef } from "@/lib/admin/status";
import { daysBetween, fmtShort } from "@/lib/admin/time";
import type { AdminKeyRequest, AdminKeyStatus } from "@/lib/admin/types";

type KeyType = AdminKeyRequest["keyType"];

const STAGES: { label: string; icon: string; statuses: AdminKeyStatus[] }[] = [
  { label: "Awaiting payment", icon: "wallet", statuses: ["pending_payment"] },
  { label: "To prepare", icon: "box", statuses: ["paid_pending_pickup"] },
  { label: "Ready for pickup", icon: "inbox", statuses: ["ready_for_pickup"] },
  { label: "Picked up", icon: "check-circle", statuses: ["picked_up"] },
  { label: "Not completed / Refunded", icon: "undo", statuses: ["payment_not_completed", "refunded"] },
];

const KEY_ICON: Record<KeyType, string> = { "Apartment key": "key", "Mailbox key": "envelope", "Building fob": "id-card" };
const KEY_TYPES: KeyType[] = ["Apartment key", "Mailbox key", "Building fob"];

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

interface Row {
  k: AdminKeyRequest;
  name: string;
  where: string;
  urgent: boolean;
  due: string | null;
  /** 0–100: time elapsed toward the pickup SLA (only while preparing). */
  sla: number | null;
  status: string;
  tone: string;
}

export function ExtraKeysView() {
  const { state, scope, can, act, ask } = useAdmin();
  const q = useQuery();
  const view = q.get("view", "board") === "table" ? "table" : "board";
  const search = q.get("q");
  const type = q.get("type") as KeyType | "";
  const keysCap = can("keys");

  const rows = useMemo<Row[]>(() => {
    const term = search.trim().toLowerCase();
    return state.keys
      .filter((k) => sel.inScope(scope, k.buildingId))
      .filter((k) => !type || k.keyType === type)
      .map((k) => {
        const ctx = sel.residentContext(state, k.residentId);
        const due = sel.keySlaDue(state, k);
        let sla: number | null = null;
        if (k.status === "paid_pending_pickup" && k.paidIso && due) {
          const span = Math.max(1, daysBetween(k.paidIso, due));
          sla = Math.min(100, Math.max(4, Math.round((daysBetween(k.paidIso, state.todayIso) / span) * 100)));
        }
        const d = statusDef("key", k.status);
        return {
          k,
          name: sel.residentName(state, k.residentId),
          where: ctx ? `${ctx.building.name} · ${ctx.unit}` : "",
          urgent: sel.keyUrgent(state, k),
          due,
          sla,
          status: d.a,
          tone: d.t,
        };
      })
      .filter((r) => !term || [r.k.id, r.name, r.where, r.k.keyType].some((s) => s.toLowerCase().includes(term)))
      .sort((a, z) => (a.urgent === z.urgent ? z.k.requestedIso.localeCompare(a.k.requestedIso) : a.urgent ? -1 : 1));
  }, [state, scope, search, type]);

  const open = (id: string) => q.set({ open: id });

  const markReady = (e: MouseEvent, k: AdminKeyRequest) => {
    e.stopPropagation();
    act("markKeysReady", k.id);
  };
  const markPickedUp = async (e: MouseEvent, k: AdminKeyRequest) => {
    e.stopPropagation();
    const household = sel.household(state, sel.residentContext(state, k.residentId)?.lease.id ?? "");
    const who = await ask({
      title: "Mark picked up",
      body: `Only people on the lease can pick up keys: ${household.map((x) => x.fullName).join(", ")}.`,
      input: { label: "Picked up by", required: true, initial: sel.residentName(state, k.residentId) },
      confirmLabel: "Mark picked up",
    });
    if (who) act("markKeysPickedUp", k.id, who);
  };

  const statusTag = (r: Row) => <Tag value={r.urgent ? "Overdue" : r.status} rounded className={`xk-tag t-${r.urgent ? "err" : r.tone}`} />;

  const meta = (r: Row) =>
    r.k.status === "picked_up"
      ? `by ${r.k.pickedUpBy}`
      : r.k.status === "paid_pending_pickup" && r.due
        ? `due ${fmtShort(r.due)}`
        : sel.daysAgo(state, r.k.requestedIso);

  const quickAction = (r: Row) => {
    if (r.k.status === "paid_pending_pickup")
      return (
        <Button className="xk-act" label="Mark ready" icon="pi pi-check" size="small" rounded disabled={!keysCap} tooltip={capTitle("keys", keysCap)} tooltipOptions={{ showOnDisabled: true }} onClick={(e) => markReady(e, r.k)} />
      );
    if (r.k.status === "ready_for_pickup")
      return (
        <Button className="xk-act" label="Hand over" icon="pi pi-user" size="small" rounded outlined disabled={!keysCap} tooltip={capTitle("keys", keysCap)} tooltipOptions={{ showOnDisabled: true }} onClick={(e) => markPickedUp(e, r.k)} />
      );
    return null;
  };

  // Card = static container + one stretched "open" button (no nested interactive controls).
  // The column already states the status, so the card carries no status tag.
  const card = (r: Row) => (
    <article key={r.k.id} className={`xk-card${r.urgent ? " is-urgent" : ""}${r.k.status === "paid_pending_pickup" ? " is-act" : ""}`}>
      <div className="xk-card-top">
        <span className="xk-type">
          <PrimeIcon icon={KEY_ICON[r.k.keyType]} />
        </span>
        <span className="xk-what">
          <button type="button" className="xk-open" onClick={() => open(r.k.id)} aria-label={`Open ${r.k.id}: ${r.k.quantity} × ${r.k.keyType} for ${r.name}`}>
            <em>{r.k.quantity}×</em> {r.k.keyType}
          </button>
          <small>
            {r.k.id} · {fmtShort(r.k.requestedIso)}
          </small>
        </span>
      </div>
      <div className="xk-who">
        <Avatar label={initials(r.name)} shape="circle" aria-hidden />
        <span>
          <b>{r.name}</b>
          <small>{r.where}</small>
        </span>
      </div>
      {r.sla != null ? (
        <div className="xk-sla">
          <ProgressBar value={r.sla} showValue={false} className={r.urgent ? "is-late" : undefined} aria-label="Time elapsed toward pickup deadline" />
          <small className={r.urgent ? "xk-late" : undefined}>
            {r.urgent ? <PrimeIcon icon="exclamation-circle" /> : null}
            {r.urgent ? `Overdue · was due ${fmtShort(r.due!)}` : `Ready by ${fmtShort(r.due!)}`}
          </small>
        </div>
      ) : null}
      <div className="xk-foot">
        <span className="xk-money">{sel.money(r.k.totalCents)}</span>
        {quickAction(r)}
      </div>
    </article>
  );

  const typeOptions = [{ label: "All key types", value: "" }, ...KEY_TYPES.map((t) => ({ label: t, value: t }))];
  const viewOptions = [
    { value: "board", icon: "th-large", label: "Board" },
    { value: "table", icon: "list", label: "Table" },
  ];

  return (
    <div className="xk">
      <PageHead
        eyebrow="Operations"
        title="Extra keys"
        lead={`Prepare and hand over keys paid in Extra key. Pickup SLA: ${state.policies.keySlaBusinessDays} business days after payment (weekends skipped, holidays not modelled).`}
      />

      <div className="xk-bar">
        <IconField iconPosition="left" className="xk-search">
          <InputIcon className="pi pi-search" />
          <InputText value={search} placeholder="Search resident, unit or request" aria-label="Search key requests" onChange={(e) => q.set({ q: e.target.value || null })} />
        </IconField>
        <Dropdown className="xk-dd" panelClassName="xk-dd-panel" value={type} options={typeOptions} optionLabel="label" optionValue="value" onChange={(e) => q.set({ type: (e.value as string) || null })} aria-label="Key type" />
        <span className="xk-count">
          <b>{rows.length}</b> request{rows.length === 1 ? "" : "s"}
        </span>
        <SelectButton
          className="xk-view"
          value={view}
          options={viewOptions}
          optionValue="value"
          allowEmpty={false}
          itemTemplate={(o: (typeof viewOptions)[number]) => (
            <span>
              <PrimeIcon icon={o.icon} /> {o.label}
            </span>
          )}
          onChange={(e) => q.set({ view: e.value === "table" ? "table" : null })}
        />
      </div>

      {view === "board" ? (
        <div className="xk-board">
          {STAGES.map((st, i) => {
            const items = rows.filter((r) => st.statuses.includes(r.k.status));
            return (
              <section className="xk-col" key={st.label} aria-label={st.label}>
                <header className="xk-col-head">
                  <span className="xk-step">{String(i + 1).padStart(2, "0")}</span>
                  <span className="xk-col-ic">
                    <PrimeIcon icon={st.icon} />
                  </span>
                  <h3>{st.label}</h3>
                  <Badge value={items.length} className={items.length ? "is-on" : undefined} />
                </header>
                <div className="xk-col-body">
                  {items.length ? (
                    items.map(card)
                  ) : (
                    <div className="xk-empty">
                      <PrimeIcon icon={st.icon} />
                      <span>No requests</span>
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="xk-table">
          <DataTable
            value={rows}
            dataKey="k.id"
            sortMode="single"
            removableSort
            paginator={rows.length > 10}
            rows={10}
            rowHover
            onRowClick={(e) => open((e.data as Row).k.id)}
            rowClassName={(r: Row) => (r.urgent ? "is-urgent" : "")}
            emptyMessage={
              <div className="xk-empty">
                <PrimeIcon icon="key" />
                <span>No key requests match.</span>
              </div>
            }
          >
            <Column
              header="Request"
              field="k.id"
              sortable
              body={(r: Row) => (
                <span className="xk-cell-what">
                  <span className="xk-type sm">
                    <PrimeIcon icon={KEY_ICON[r.k.keyType]} />
                  </span>
                  <span>
                    <b>
                      {r.k.quantity}× {r.k.keyType}
                    </b>
                    <small>{r.k.id}</small>
                  </span>
                </span>
              )}
            />
            <Column
              header="Resident"
              field="name"
              sortable
              body={(r: Row) => (
                <span className="xk-who">
                  <Avatar label={initials(r.name)} shape="circle" />
                  <span>
                    <b>{r.name}</b>
                    <small>{r.where}</small>
                  </span>
                </span>
              )}
            />
            <Column header="Total" field="k.totalCents" sortable body={(r: Row) => <span className="xk-money">{sel.money(r.k.totalCents)}</span>} />
            <Column header="Status" field="status" sortable body={statusTag} />
            <Column header="Requested" field="k.requestedIso" sortable body={(r: Row) => fmtShort(r.k.requestedIso)} />
            <Column header="Due / handed over" body={(r: Row) => <span className={r.urgent ? "xk-late" : "muted"}>{meta(r)}</span>} />
            <Column header="" body={(r: Row) => quickAction(r)} style={{ width: 150, textAlign: "right" }} />
          </DataTable>
        </div>
      )}

      <KeyDrawer id={q.get("open") || null} onClose={() => q.set({ open: null })} />
    </div>
  );
}
