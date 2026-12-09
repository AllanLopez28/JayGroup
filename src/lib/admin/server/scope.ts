import "server-only";

// What a staff member's browser receives: only the buildings their profile covers.
// Writes are checked again on the server by the commands (can + scope).

import { scopeIncludes } from "@/lib/admin/demo-profiles";
import { announcementInScope, documentInScope, type Scope } from "@/lib/admin/selectors";
import type { AdminState, DemoProfile } from "@/lib/admin/types";

export function scopeStateFor(state: AdminState, profile: DemoProfile): AdminState {
  if (profile.buildings === "all") return state;
  const inB = (id: string) => scopeIncludes(profile.buildings, id);
  const scope: Scope = { profile, selected: "all" };
  const leases = state.leases.filter((l) => inB(l.buildingId));
  const L = new Set(leases.map((l) => l.id));
  const residents = state.residents.filter((r) => L.has(r.leaseId));
  const hiddenEmails = new Set(
    state.residents.filter((r) => !L.has(r.leaseId) && r.email).map((r) => r.email!.toLowerCase())
  );
  return {
    ...state,
    buildings: state.buildings.filter((b) => inB(b.id)),
    units: state.units.filter((u) => inB(u.buildingId)),
    leases,
    residents,
    rent: state.rent.filter((c) => L.has(c.leaseId)),
    payments: state.payments.filter((p) => inB(p.buildingId)),
    bookings: state.bookings.filter((b) => inB(b.buildingId)),
    keys: state.keys.filter((k) => inB(k.buildingId)),
    renewals: state.renewals.filter((r) => L.has(r.leaseId)),
    documents: state.documents.filter((d) => documentInScope(state, scope, d)),
    announcements: state.announcements.filter((a) => announcementInScope(scope, a)),
    feedback: state.feedback.filter((f) => inB(f.buildingId)),
    spaces: state.spaces.filter((s) => inB(s.buildingId)),
    outbox: state.outbox.filter((m) => !hiddenEmails.has(m.to.toLowerCase())),
    audit: state.audit.filter((a) => a.buildingId === "all" || inB(a.buildingId)),
  };
}
