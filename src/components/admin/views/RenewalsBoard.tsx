"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { Avatar } from "primereact/avatar";
import { Badge } from "primereact/badge";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { IconField } from "primereact/iconfield";
import { InputIcon } from "primereact/inputicon";
import { InputText } from "primereact/inputtext";
import { SelectButton } from "primereact/selectbutton";
import { Tag } from "primereact/tag";
import { useAdmin } from "@/components/admin/AdminProvider";
import { useQuery } from "@/components/admin/hooks";
import { PageHead, capTitle } from "@/components/admin/ui";
import { PrimeIcon } from "@/components/ui/PrimeIcon";
import { methodLabel } from "@/lib/admin/adapters";
import * as sel from "@/lib/admin/selectors";
import { statusDef } from "@/lib/admin/status";
import { daysBetween, fmtDate, fmtShort } from "@/lib/admin/time";
import type { AdminRenewal } from "@/lib/admin/types";
import type { RenewalStage } from "@/lib/renewals/types";

/** Pipeline stages, in order. `who` says whose move it is. */
const STAGES: { label: string; icon: string; who: string; stages: RenewalStage[] }[] = [
  { label: "Not offered", icon: "file-edit", who: "Staff", stages: ["not_due"] },
  { label: "Offer sent", icon: "send", who: "Resident", stages: ["offer"] },
  { label: "Choosing method", icon: "list-check", who: "Resident", stages: ["method"] },
  { label: "E-sign", icon: "pen-to-square", who: "Staff & resident", stages: ["esign_requested", "esign_sent"] },
  { label: "Visit", icon: "calendar", who: "Staff", stages: ["visit_requested", "visit_scheduled"] },
  { label: "Upload", icon: "upload", who: "Staff & resident", stages: ["upload", "upload_review", "changes"] },
  { label: "Countersign", icon: "verified", who: "Manager", stages: ["countersign"] },
  { label: "Renewed", icon: "check-circle", who: "Done", stages: ["completed"] },
  { label: "Not renewing", icon: "sign-out", who: "Staff", stages: ["declined"] },
];


function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

function fill(text: string, vars: Record<string, string>) {
  return text.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? "");
}

/** The column already names the stage, so the card says what happens next instead. */
function cardHint(r: AdminRenewal, label: string): string | null {
  const o = r.offer;
  switch (o.stage) {
    case "not_due":
      return "Create the renewal offer";
    case "offer":
      return o.viewedAtIso ? `Viewed ${fmtShort(o.viewedAtIso)} · waiting for reply` : "Not viewed yet";
    case "method":
      return o.acceptedTermMonths ? `Accepted ${o.acceptedTermMonths} mo · picking how to sign` : "Picking how to sign";
    case "completed":
      return null;
    case "declined":
      return "Plan move-out and list the unit";
    default:
      return label;
  }
}

interface Row {
  r: AdminRenewal;
  ref: string;
  name: string;
  building: string;
  unit: string;
  endIso: string;
  daysLeft: number;
  /** Stage label for the table (e.g. "Send e-sign envelope"). */
  next: string;
  /** Card hint: the next move, without repeating the column name; null when there is none. */
  hint: string | null;
  tone: string;
  staff: boolean;
  rent: string;
  rentNote: string;
  method: string;
}

export function RenewalsView({ OfferDrawer }: { OfferDrawer: (p: { renewalId: string | null; onClose: () => void }) => React.ReactNode }) {
  const { state, scope, can } = useAdmin();
  const q = useQuery();
  const router = useRouter();
  const view = q.get("view", "pipeline") === "table" ? "table" : "pipeline";
  const staffOnly = q.get("filter") === "staff";
  const search = q.get("q");
  const renew = can("renew");

  const all = useMemo<Row[]>(() => {
    return state.renewals
      .map((r) => {
        const l = sel.lease(state, r.leaseId)!;
        const d = statusDef("renewal", r.offer.stage);
        const acc = r.offer.options.find((o) => o.termMonths === r.offer.acceptedTermMonths);
        return {
          r,
          ref: r.hasOffer ? r.id : "No offer yet",
          name: sel.residentName(state, r.residentId),
          building: sel.building(state, l.buildingId)?.name ?? "",
          unit: sel.unitLabel(l),
          endIso: r.offer.currentEndIso,
          daysLeft: daysBetween(state.todayIso, r.offer.currentEndIso),
          next: fill(d.a, sel.renewalVars(r)),
          hint: cardHint(r, fill(d.a, sel.renewalVars(r))),
          tone: d.t,
          staff: sel.renewalNeedsStaff(r),
          rent: sel.money(acc ? acc.monthlyRentCents : r.offer.currentRentCents, false),
          rentNote: acc ? `${acc.termMonths}-mo term` : "current rent",
          method: r.offer.method ?? "",
          _b: l.buildingId,
        };
      })
      .filter((x) => sel.inScope(scope, x._b));
  }, [state, scope]);

  const term = search.trim().toLowerCase();
  const rows = all
    .filter((x) => !staffOnly || (x.staff && x.r.offer.stage !== "not_due"))
    .filter((x) => !term || [x.ref, x.name, x.building, x.unit].some((s) => s.toLowerCase().includes(term)))
    .sort((a, z) => (a.staff === z.staff ? a.daysLeft - z.daysLeft : a.staff ? -1 : 1));
  const staffCount = all.filter((x) => x.staff && x.r.offer.stage !== "not_due").length;
  const notDue = all.find((x) => x.r.offer.stage === "not_due");

  const open = (r: AdminRenewal) => (r.hasOffer && r.offer.stage !== "not_due" ? router.push(`/admin/renewals/${r.id}`) : q.set({ create: r.id }));

  const endsLabel = (x: Row) => (x.daysLeft < 0 ? `Ended ${-x.daysLeft} days ago` : `${x.daysLeft} days left`);
  const endsTone = (x: Row) => (x.r.offer.stage === "completed" || x.r.offer.stage === "declined" ? "" : x.daysLeft <= 30 ? "is-late" : x.daysLeft <= 60 ? "is-soon" : "");

  const card = (x: Row) => (
    <article key={x.r.id} className={`xk-card rn-card${x.staff ? " is-act" : ""}`}>
      <div className="xk-who">
        <Avatar label={initials(x.name)} shape="circle" aria-hidden />
        <span>
          <button type="button" className="xk-open" onClick={() => open(x.r)} aria-label={`Open renewal for ${x.name}, ${x.building} unit ${x.unit}`}>
            {x.name}
          </button>
          <small>
            {x.building} · {x.unit}
          </small>
        </span>
      </div>
      {x.hint ? (
        <p className={`rn-next${x.staff ? " is-staff" : ""}`}>
          {x.staff ? <PrimeIcon icon="bolt" /> : null}
          {x.hint}
        </p>
      ) : null}
      <p className="rn-meta">
        <b>{x.rent}</b>
        <span aria-hidden>·</span>
        <span className={endsTone(x)}>{x.daysLeft < 0 ? `ended ${-x.daysLeft} days ago` : `ends in ${x.daysLeft} days`}</span>
      </p>
    </article>
  );

  const filterOptions = [
    { value: "", label: "All", n: all.length },
    { value: "staff", label: "Needs staff", n: staffCount },
  ];
  const viewOptions = [
    { value: "pipeline", icon: "th-large", label: "Pipeline" },
    { value: "table", icon: "list", label: "Table" },
  ];

  return (
    <div className="xk rn">
      <PageHead
        eyebrow="Operations"
        title="Lease renewals"
        lead="Every renewal as a pipeline. Highlighted cards are waiting for staff. E-sign and visits are simulated: no envelope or calendar invite is really sent."
      >
        {notDue ? (
          <Button
            className="xk-act rn-create"
            label="Create offer"
            icon="pi pi-plus"
            rounded
            disabled={!renew}
            tooltip={capTitle("renew", renew)}
            tooltipOptions={{ showOnDisabled: true, position: "bottom" }}
            onClick={() => q.set({ create: notDue.r.id })}
          />
        ) : null}
      </PageHead>

      <div className="xk-bar">
        <IconField iconPosition="left" className="xk-search">
          <InputIcon className="pi pi-search" />
          <InputText value={search} placeholder="Search resident, unit or reference" aria-label="Search renewals" onChange={(e) => q.set({ q: e.target.value || null })} />
        </IconField>
        <SelectButton
          className="rn-filter"
          value={staffOnly ? "staff" : ""}
          options={filterOptions}
          optionValue="value"
          allowEmpty={false}
          itemTemplate={(o: (typeof filterOptions)[number]) => (
            <span>
              {o.value === "staff" ? <PrimeIcon icon="bolt" /> : null} {o.label} <em>{o.n}</em>
            </span>
          )}
          onChange={(e) => q.set({ filter: e.value || null })}
        />
        <span className="xk-count">
          <b>{rows.length}</b> renewal{rows.length === 1 ? "" : "s"}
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

      {view === "pipeline" ? (
        <>
          <div className="xk-board rn-board">
            {STAGES.map((st, i) => {
              const items = rows.filter((x) => st.stages.includes(x.r.offer.stage));
              return (
                <section className="xk-col" key={st.label} id={`rn-stage-${i}`} aria-label={st.label}>
                  <header className="xk-col-head">
                    <span className="xk-step">{String(i + 1).padStart(2, "0")}</span>
                    <span className="xk-col-ic">
                      <PrimeIcon icon={st.icon} />
                    </span>
                    <h3>
                      {st.label}
                      <small>{st.who}</small>
                    </h3>
                    <Badge value={items.length} className={items.length ? "is-on" : undefined} />
                  </header>
                  <div className="xk-col-body">
                    {items.length ? (
                      items.map(card)
                    ) : (
                      <div className="xk-empty">
                        <PrimeIcon icon={st.icon} />
                        <span>No renewals</span>
                      </div>
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        </>
      ) : (
        <div className="xk-table">
          <DataTable
            value={rows}
            dataKey="r.id"
            removableSort
            paginator={rows.length > 10}
            rows={10}
            rowHover
            onRowClick={(e) => open((e.data as Row).r)}
            rowClassName={(x: Row) => (x.staff ? "is-staff" : "")}
            emptyMessage={
              <div className="xk-empty">
                <PrimeIcon icon="refresh" />
                <span>No renewals match.</span>
              </div>
            }
          >
            <Column
              header="Resident"
              field="name"
              sortable
              body={(x: Row) => (
                <span className="xk-who">
                  <Avatar label={initials(x.name)} shape="circle" />
                  <span>
                    <b>{x.name}</b>
                    <small>
                      {x.building} · {x.unit}
                    </small>
                  </span>
                </span>
              )}
            />
            <Column header="Reference" field="ref" sortable body={(x: Row) => <span className="rn-ref">{x.ref}</span>} />
            <Column
              header="Lease ends"
              field="daysLeft"
              sortable
              body={(x: Row) => (
                <span className="rn-cell-ends">
                  {fmtDate(x.endIso)}
                  <b className={endsTone(x)}>{endsLabel(x)}</b>
                </span>
              )}
            />
            <Column
              header="Rent"
              body={(x: Row) => (
                <span className="rn-rent">
                  <span className="xk-money">{x.rent}</span>
                  <small>{x.rentNote}</small>
                </span>
              )}
            />
            <Column header="Method" field="method" sortable body={(x: Row) => (x.method ? methodLabel(x.r.offer.method) : <span className="muted">—</span>)} />
            <Column header="Stage" field="next" sortable body={(x: Row) => <Tag value={x.next} rounded className={`xk-tag t-${x.staff ? "warn" : x.tone === "ok" ? "ok" : x.tone === "err" ? "err" : "info"}`} />} />
            <Column header="Respond by" body={(x: Row) => (x.r.offer.respondByIso ? fmtShort(x.r.offer.respondByIso) : <span className="muted">—</span>)} />
            <Column header="Sign by" body={(x: Row) => (x.r.offer.signByIso ? fmtShort(x.r.offer.signByIso) : <span className="muted">—</span>)} />
            <Column header="Viewed" body={(x: Row) => (x.r.offer.viewedAtIso ? fmtShort(x.r.offer.viewedAtIso) : <span className="muted">Not yet</span>)} />
          </DataTable>
        </div>
      )}

      <OfferDrawer renewalId={q.get("create") || null} onClose={() => q.set({ create: null })} />
    </div>
  );
}
