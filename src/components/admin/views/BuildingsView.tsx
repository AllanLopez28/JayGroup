"use client";

import Link from "next/link";
import { useState } from "react";
import { useAdmin } from "@/components/admin/AdminProvider";
import { useQuery } from "@/components/admin/hooks";
import { Card, Drawer, Empty, Field, Kv, PageHead, SyncNote, capTitle } from "@/components/admin/ui";
import { editBuilding } from "@/lib/admin/commands";
import * as sel from "@/lib/admin/selectors";

export function BuildingsView() {
  const { state, scope, profile, can } = useAdmin();
  const q = useQuery();
  const [editing, setEditing] = useState(false);
  const blds = sel.profileBuildings(state, profile).filter((b) => scope.selected === "all" || b.id === scope.selected);
  const wanted = q.get("building");
  const b = blds.find((x) => x.id === wanted) ?? blds.find((x) => x.id === "the-fleet") ?? blds[0];
  if (!b) return <Empty>No buildings in your scope.</Empty>;
  const units = state.units.filter((u) => u.buildingId === b.id);
  const spaces = state.spaces.filter((s) => s.buildingId === b.id);
  const edit = can("edit");
  return (
    <>
      <PageHead eyebrow="People" title="Buildings & units" lead="Sample inventory, occupancy and the building team shown to residents. Unit counts are a reduced demo inventory, not the real buildings." />
      <div className="grid2 g-wide">
        <div className="stack" style={{ gap: 10 }}>
          {blds.map((x) => {
            const us = state.units.filter((u) => u.buildingId === x.id);
            const n = us.filter((u) => u.status !== "vacant").length;
            const pct = us.length ? Math.round((n / us.length) * 100) : 0;
            return (
              <button key={x.id} className="bcard" type="button" aria-pressed={x.id === b.id} onClick={() => q.set({ building: x.id })}>
                <span className="ph" style={x.photo ? { backgroundImage: `url(${x.photo})` } : undefined} />
                <span>
                  <b style={{ display: "block" }}>{x.name}</b>
                  <small className="muted">{x.hood}</small>
                  <span className="meter" style={{ marginTop: 8, display: "block" }}><i style={{ width: `${pct}%` }} /></span>
                  <small className="muted">{x.inDevelopment ? "In development · no units yet" : `${pct}% occupied · ${us.length} sample units · manager ${x.managerName}`}</small>
                </span>
              </button>
            );
          })}
        </div>
        <Card
          title={<span style={{ fontSize: 20 }}>{b.name}</span>}
          sub={`${b.hood} · ${b.address}`}
          actions={<button className="abtn ghost sm" type="button" disabled={!edit} title={capTitle("edit", edit)} onClick={() => setEditing(true)}>Edit building</button>}
        >
          <div style={{ marginBottom: 18 }}>
            <Kv rows={[["Building team phone", b.teamPhone], ["Building team e-mail", b.teamEmail], ["Assigned manager", b.managerName], ["Bookable spaces", spaces.length ? spaces.map((s) => s.name).join(", ") : "—"]]} />
          </div>
          <SyncNote title="Resident portal">The phone and e-mail above appear in every resident&apos;s sidebar; the assigned manager signs renewals. (Preview only — the real portal is not updated from here.)</SyncNote>
          <div className="chead" style={{ marginTop: 20 }}>
            <h2>Units</h2>
            <span className="legend">
              <span><i style={{ background: "var(--ok-bg)", border: "1px solid #cfe2d6" }} />Occupied</span>
              <span><i style={{ background: "var(--warn-bg)" }} />Notice</span>
              <span><i className="e" style={{ background: "#fff", border: "1px dashed var(--line-2)" }} />Vacant</span>
            </span>
          </div>
          {b.inDevelopment ? (
            <Empty>{b.name} is in development. Units will appear here once leasing opens.</Empty>
          ) : (
            <div className="units">
              {units.map((u) => {
                const r = u.leaseId ? sel.primaryOf(state, u.leaseId) : undefined;
                const label = r ? `${r.fullName.split(" ")[0]} ${r.fullName.split(" ")[1]?.[0] ?? ""}.` : u.status === "vacant" ? "Vacant" : "Leased (sample)";
                return r ? (
                  <Link key={u.id} className={`unit ${u.status}`} href={`/admin/residents/${r.id}`} style={{ textDecoration: "none", color: "inherit" }}>
                    <b>{u.label}</b>
                    <span className="muted">{label}</span>
                  </Link>
                ) : (
                  <div key={u.id} className={`unit ${u.status}`}>
                    <b>{u.label}</b>
                    <span className="muted">{label}</span>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>
      <EditBuildingDrawer key={`${b.id}-${editing}`} buildingId={b.id} open={editing} onClose={() => setEditing(false)} />
    </>
  );
}

function EditBuildingDrawer({ buildingId, open, onClose }: { buildingId: string; open: boolean; onClose: () => void }) {
  const { state, act } = useAdmin();
  const b = sel.building(state, buildingId)!;
  const [f, setF] = useState({ managerName: b.managerName, teamPhone: b.teamPhone, teamEmail: b.teamEmail });
  const save = () => {
    if (act((s, c) => editBuilding(s, c, buildingId, f)).ok) onClose();
  };
  return (
    <Drawer open={open} onClose={onClose} eyebrow="Building" title={`Edit ${b.name}`} footer={<><button className="abtn ghost sm" type="button" onClick={onClose}>Cancel</button><button className="abtn sm" type="button" onClick={save}>Save</button></>}>
      <p className="muted">Name, address and photo come from the public site data and are not edited here.</p>
      <Field label="Assigned manager"><input value={f.managerName} onChange={(e) => setF({ ...f, managerName: e.target.value })} /></Field>
      <Field label="Building team phone"><input value={f.teamPhone} onChange={(e) => setF({ ...f, teamPhone: e.target.value })} /></Field>
      <Field label="Building team e-mail"><input type="email" value={f.teamEmail} onChange={(e) => setF({ ...f, teamEmail: e.target.value })} /></Field>
    </Drawer>
  );
}
