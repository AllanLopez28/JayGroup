"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { Avatar } from "primereact/avatar";
import { Button } from "primereact/button";
import { Chip } from "primereact/chip";
import { InputText } from "primereact/inputtext";
import { Knob } from "primereact/knob";
import { ListBox } from "primereact/listbox";
import { MeterGroup, type MeterGroupValue } from "primereact/metergroup";
import { ProgressBar } from "primereact/progressbar";
import { SelectButton } from "primereact/selectbutton";
import { Tag } from "primereact/tag";
import { Tooltip } from "primereact/tooltip";
import { useAdmin } from "@/components/admin/AdminProvider";
import { useQuery } from "@/components/admin/hooks";
import { Drawer, Empty, Field, PageHead, capTitle } from "@/components/admin/ui";
import { PrimeIcon } from "@/components/ui/PrimeIcon";
import * as sel from "@/lib/admin/selectors";
import type { AdminBuilding, AdminUnit, UnitStatus } from "@/lib/admin/types";

type UnitFilter = "all" | UnitStatus;

const noSubscribe = () => () => {};
/** True only in the browser. Knob's arc math differs in the last float digit between server and client, so it renders client-side. */
function useIsClient() {
  return useSyncExternalStore(noSubscribe, () => true, () => false);
}

function OccupancyKnob({ value }: { value: number }) {
  const isClient = useIsClient();
  return (
    <div className="bx-knob">
      {isClient ? (
        <Knob value={value} readOnly size={92} strokeWidth={7} valueColor="#a9c6cf" rangeColor="rgba(255,255,255,.16)" textColor="#ffffff" valueTemplate="{value}%" />
      ) : (
        <span className="bx-knob-ph" aria-hidden="true" />
      )}
      <small>occupied</small>
    </div>
  );
}

const STATUS_LABEL: Record<UnitStatus, string> = { occupied: "Occupied", notice: "Notice", vacant: "Vacant" };
// Buildings accent green (#304b56) and its tints — see --bx-g* in admin.css.
const STATUS_COLOR: Record<UnitStatus, string> = { occupied: "#304b56", notice: "#8fb0ba", vacant: "#dfe2e9" };

function counts(units: AdminUnit[]) {
  const c = { occupied: 0, notice: 0, vacant: 0 };
  for (const u of units) c[u.status] += 1;
  const total = units.length;
  const pct = total ? Math.round(((c.occupied + c.notice) / total) * 100) : 0;
  return { ...c, total, pct };
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

function meterValues(c: ReturnType<typeof counts>): MeterGroupValue[] {
  return (["occupied", "notice", "vacant"] as const).map((s) => ({ label: STATUS_LABEL[s], value: c[s], color: STATUS_COLOR[s], status: s }));
}

/** Legend for a MeterGroup: dot, label, count. */
function MeterLegend({ values }: { values: MeterGroupValue[] }) {
  return (
    <ul className="bx-legend">
      {values.map((v) => (
        <li key={String(v.label)}>
          <i style={{ background: v.color }} />
          {String(v.label)} <b>{v.value}</b>
        </li>
      ))}
    </ul>
  );
}

export function BuildingsView() {
  const { state, scope, profile, can } = useAdmin();
  const q = useQuery();
  const [editing, setEditing] = useState(false);
  const [filter, setFilter] = useState<UnitFilter>("all");
  const blds = sel.profileBuildings(state, profile).filter((b) => scope.selected === "all" || b.id === scope.selected);
  const wanted = q.get("building");
  const b = blds.find((x) => x.id === wanted) ?? blds.find((x) => x.id === "the-fleet") ?? blds[0];

  const unitsByBuilding = useMemo(() => {
    const m = new Map<string, AdminUnit[]>();
    for (const u of state.units) {
      const list = m.get(u.buildingId);
      if (list) list.push(u);
      else m.set(u.buildingId, [u]);
    }
    return m;
  }, [state.units]);

  if (!b) return <Empty>No buildings in your scope.</Empty>;

  const units = unitsByBuilding.get(b.id) ?? [];
  const c = counts(units);
  const spaces = state.spaces.filter((s) => s.buildingId === b.id);
  const edit = can("edit");

  const shown = filter === "all" ? units : units.filter((u) => u.status === filter);
  const floors = [...new Set(shown.map((u) => u.floor))].sort((a, z) => z - a);

  const buildingItem = (x: AdminBuilding) => {
    const xc = counts(unitsByBuilding.get(x.id) ?? []);
    return (
      <div className="bx-item">
        <span className="bx-thumb" style={x.photo ? { backgroundImage: `url(${x.photo})` } : undefined} />
        <span className="bx-item-main">
          <span className="bx-item-top">
            <b>{x.name}</b>
            {x.inDevelopment ? <Tag value="In development" rounded className="bx-tag-dev" /> : <span className="bx-pct">{xc.pct}%</span>}
          </span>
          <small>
            <PrimeIcon icon="map-marker" /> {x.hood}
          </small>
          {x.inDevelopment ? null : <ProgressBar value={xc.pct} showValue={false} />}
          <small className="bx-item-meta">
            {x.inDevelopment ? "No units yet" : `${xc.total} sample units · ${/unassigned/i.test(x.managerName) ? "no manager" : x.managerName}`}
          </small>
        </span>
      </div>
    );
  };

  const filterOptions: { value: UnitFilter; label: string; n: number }[] = [
    { value: "all", label: "All", n: c.total },
    { value: "occupied", label: "Occupied", n: c.occupied },
    { value: "notice", label: "Notice", n: c.notice },
    { value: "vacant", label: "Vacant", n: c.vacant },
  ];

  return (
    <div className="bx">
      <PageHead eyebrow="People" title="Buildings & units" lead="Sample inventory, occupancy and the building team shown to residents. Unit counts are a reduced demo inventory, not the real buildings." />

      <div className="grid2 g-wide">
        {/* Building picker */}
        <section className="bx-list" aria-label="Buildings">
          <ListBox
            value={b.id}
            options={blds}
            optionValue="id"
            optionLabel="name"
            filter
            filterBy="name,hood"
            filterPlaceholder="Filter buildings"
            itemTemplate={buildingItem}
            onChange={(e) => {
              if (e.value) q.set({ building: e.value as string });
            }}
            aria-label="Buildings"
          />
        </section>

        {/* Building detail */}
        <section className="bx-detail" aria-label={b.name}>
          <header className="bx-hero" style={b.photo ? { backgroundImage: `url(${b.photo})` } : undefined}>
            <div className="bx-hero-shade" />
            <div className="bx-hero-body">
              <div>
                <span className="bx-eyebrow">
                  <PrimeIcon icon="map-marker" /> {b.hood}
                </span>
                <h2 className="bx-title">{b.name}</h2>
                <p className="bx-address">{b.address}</p>
              </div>
              <div className="bx-hero-side">
                {b.inDevelopment ? (
                  <Tag value="In development" rounded className="bx-tag-dev" />
                ) : (
                  <OccupancyKnob value={c.pct} />
                )}
              </div>
            </div>
            <Button
              className="bx-edit"
              label="Edit building"
              icon="pi pi-pencil"
              size="small"
              rounded
              disabled={!edit}
              tooltip={capTitle("edit", edit) || undefined}
              tooltipOptions={{ showOnDisabled: true, position: "left" }}
              onClick={() => setEditing(true)}
            />
          </header>

          <div className="bx-body">
            <div className="bx-team">
              <div className="bx-block">
                <h3>Building team</h3>
                <div className="bx-manager">
                  <Avatar label={initials(b.managerName) || "?"} shape="circle" size="large" className={/unassigned/i.test(b.managerName) ? "is-empty" : undefined} />
                  <div>
                    <b>{b.managerName}</b>
                    <small>Assigned manager · signs renewals</small>
                  </div>
                </div>
                <a className="bx-contact" href={`tel:${b.teamPhone.replace(/[^\d+]/g, "")}`}>
                  <PrimeIcon icon="phone" />
                  <span>{b.teamPhone}</span>
                </a>
                <a className="bx-contact" href={`mailto:${b.teamEmail}`}>
                  <PrimeIcon icon="envelope" />
                  <span>{b.teamEmail}</span>
                </a>
              </div>
              <div className="bx-block">
                <h3>Bookable spaces</h3>
                {spaces.length ? (
                  <div className="bx-chips">
                    {spaces.map((s) => (
                      <Chip key={s.id} label={s.name} icon={`pi ${s.active ? "pi-check-circle" : "pi-ban"}`} className={s.active ? undefined : "is-off"} />
                    ))}
                  </div>
                ) : (
                  <p className="muted">No bookable spaces in this building.</p>
                )}
                <Link className="link" href="/admin/spaces">
                  Spaces &amp; pricing
                </Link>
              </div>
            </div>

            <div className="bx-sync">
              <PrimeIcon icon="eye" />
              <p>
                <b>Shown in the resident portal</b>
                The phone and e-mail above appear in every resident&apos;s sidebar; the assigned manager signs renewals. Preview only — the real portal is not updated from here.
              </p>
            </div>

            <div className="bx-units-head">
              <div>
                <h3>Units</h3>
                {b.inDevelopment ? null : <MeterGroup values={meterValues(c)} max={Math.max(c.total, 1)} labelList={({ values }) => <MeterLegend values={values} />} />}
              </div>
              {b.inDevelopment ? null : (
                <SelectButton
                  value={filter}
                  options={filterOptions}
                  optionValue="value"
                  allowEmpty={false}
                  itemTemplate={(o: (typeof filterOptions)[number]) => (
                    <span>
                      {o.label} <em>{o.n}</em>
                    </span>
                  )}
                  onChange={(e) => setFilter(e.value as UnitFilter)}
                />
              )}
            </div>

            {b.inDevelopment ? (
              <Empty>{b.name} is in development. Units will appear here once leasing opens.</Empty>
            ) : !shown.length ? (
              <Empty>No {filter === "all" ? "" : STATUS_LABEL[filter as UnitStatus].toLowerCase()} units.</Empty>
            ) : (
              <div className="bx-stack">
                <Tooltip key={`${b.id}-${filter}`} target=".bx-unit" position="top" mouseTrack={false} showDelay={150} />
                {floors.map((fl) => (
                  <div className="bx-floor" key={fl}>
                    <span className="bx-floor-n">
                      <small>Fl</small>
                      {fl}
                    </span>
                    <div className="bx-floor-units">
                      {shown
                        .filter((u) => u.floor === fl)
                        .map((u) => {
                          const r = u.leaseId ? sel.primaryOf(state, u.leaseId) : undefined;
                          const who = r ? `${r.fullName.split(" ")[0]} ${r.fullName.split(" ")[1]?.[0] ?? ""}.` : u.status === "vacant" ? "Vacant" : "Leased";
                          const tip = `${u.label} · ${STATUS_LABEL[u.status]}${r ? ` · ${r.fullName}` : u.status === "vacant" ? "" : " · sample lease"}`;
                          const inner = (
                            <>
                              <b>{u.label}</b>
                              <span>{who}</span>
                              {r ? <PrimeIcon icon="arrow-up-right" className="bx-unit-go" /> : null}
                            </>
                          );
                          return r ? (
                            <Link key={u.id} className={`bx-unit ${u.status}`} href={`/admin/residents/${r.id}`} data-pr-tooltip={tip}>
                              {inner}
                            </Link>
                          ) : (
                            <div key={u.id} className={`bx-unit ${u.status}`} data-pr-tooltip={tip} tabIndex={0}>
                              {inner}
                            </div>
                          );
                        })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
      <EditBuildingDrawer key={`${b.id}-${editing}`} buildingId={b.id} open={editing} onClose={() => setEditing(false)} />
    </div>
  );
}

function EditBuildingDrawer({ buildingId, open, onClose }: { buildingId: string; open: boolean; onClose: () => void }) {
  const { state, act } = useAdmin();
  const b = sel.building(state, buildingId)!;
  const [f, setF] = useState({ managerName: b.managerName, teamPhone: b.teamPhone, teamEmail: b.teamEmail });
  const save = async () => {
    if ((await act("editBuilding", buildingId, f)).ok) onClose();
  };
  return (
    <Drawer
      open={open}
      onClose={onClose}
      eyebrow="Building"
      title={`Edit ${b.name}`}
      footer={
        <>
          <Button className="px-btn" label="Cancel" size="small" outlined rounded onClick={onClose} />
          <Button className="px-btn" label="Save" size="small" rounded onClick={save} />
        </>
      }
    >
      <p className="muted">Name, address and photo come from the public site data and are not edited here.</p>
      <Field label="Assigned manager">
        <InputText className="bx-input" value={f.managerName} onChange={(e) => setF({ ...f, managerName: e.target.value })} />
      </Field>
      <Field label="Building team phone">
        <InputText className="bx-input" value={f.teamPhone} onChange={(e) => setF({ ...f, teamPhone: e.target.value })} />
      </Field>
      <Field label="Building team e-mail">
        <InputText className="bx-input" type="email" value={f.teamEmail} onChange={(e) => setF({ ...f, teamEmail: e.target.value })} />
      </Field>
    </Drawer>
  );
}
