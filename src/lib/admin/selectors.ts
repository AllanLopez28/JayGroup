// Derived data for the staff panel. Pure functions over AdminState: counters, KPIs,
// tasks, balances and filters. Nothing is cached in the state itself.

import { can, scopeIncludes } from "@/lib/admin/demo-profiles";
import { STATUS, needsStaff, residentLabel, staffLabel } from "@/lib/admin/status";
import {
  addBusinessDays,
  addDays,
  addMonths,
  daysBetween,
  fmtDate,
  fmtShort,
  hoursBetween,
  nowLocal,
  periodOf,
} from "@/lib/admin/time";
import type {
  AdminAnnouncement,
  AdminBooking,
  AdminBuilding,
  AdminKeyRequest,
  AdminLease,
  AdminPayment,
  AdminRenewal,
  AdminResident,
  AdminSpace,
  AdminState,
  AnnouncementEffectiveStatus,
  DemoProfile,
  RentCharge,
  RentStatus,
} from "@/lib/admin/types";

export interface Scope {
  profile: DemoProfile;
  /** Global building selector: "all" or one building id. */
  selected: string;
}

export function inScope(scope: Scope, buildingId: string | "all"): boolean {
  if (buildingId === "all") return true;
  if (!scopeIncludes(scope.profile.buildings, buildingId)) return false;
  return scope.selected === "all" || scope.selected === buildingId;
}

/** Buildings the profile may see (ignores the selector). */
export function profileBuildings(state: AdminState, profile: DemoProfile): AdminBuilding[] {
  return state.buildings.filter((b) => scopeIncludes(profile.buildings, b.id));
}

/* ---------------- lookups ---------------- */

export const building = (s: AdminState, id: string) => s.buildings.find((b) => b.id === id);
export const lease = (s: AdminState, id: string) => s.leases.find((l) => l.id === id);
export const resident = (s: AdminState, id: string) => s.residents.find((r) => r.id === id);
export const space = (s: AdminState, id: string) => s.spaces.find((x) => x.id === id);
export const payment = (s: AdminState, id: string | null) => (id ? s.payments.find((p) => p.id === id) : undefined);
export const booking = (s: AdminState, id: string) => s.bookings.find((b) => b.id === id);
export const keyRequest = (s: AdminState, id: string) => s.keys.find((k) => k.id === id);
export const renewal = (s: AdminState, id: string) => s.renewals.find((r) => r.id === id);

export function household(s: AdminState, leaseId: string): AdminResident[] {
  return s.residents.filter((r) => r.leaseId === leaseId);
}

export function primaryOf(s: AdminState, leaseId: string): AdminResident | undefined {
  return s.residents.find((r) => r.leaseId === leaseId && r.isPrimary);
}

export function coResidents(s: AdminState, leaseId: string): AdminResident[] {
  return s.residents.filter((r) => r.leaseId === leaseId && !r.isPrimary);
}

export function unitLabel(l: AdminLease): string {
  return l.unitId.split(":")[1] ?? "";
}

export interface ResidentContext {
  resident: AdminResident;
  lease: AdminLease;
  building: AdminBuilding;
  unit: string;
}

export function residentContext(s: AdminState, residentId: string): ResidentContext | null {
  const r = resident(s, residentId);
  if (!r) return null;
  const l = lease(s, r.leaseId);
  if (!l) return null;
  const b = building(s, l.buildingId);
  if (!b) return null;
  return { resident: r, lease: l, building: b, unit: unitLabel(l) };
}

export function residentBuildingId(s: AdminState, residentId: string): string {
  return residentContext(s, residentId)?.building.id ?? "all";
}

export function residentName(s: AdminState, residentId: string): string {
  return resident(s, residentId)?.fullName ?? "Unknown resident";
}

export function initials(name: string): string {
  return name
    .split(" ")
    .map((x) => x[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

/* ---------------- rent ---------------- */

export function chargePaid(c: RentCharge): number {
  return c.payments.reduce((a, p) => a + p.amountCents, 0);
}

export function chargeExpected(c: RentCharge): number {
  return c.rentCents + c.lateFeeCents;
}

export function chargeOutstanding(c: RentCharge): number {
  return Math.max(0, chargeExpected(c) - chargePaid(c));
}

export function graceEnds(state: AdminState, period: string): string {
  return addDays(`${period}-01`, state.policies.lateFeeGraceDays);
}

export function chargeStatus(state: AdminState, c: RentCharge): RentStatus {
  if (chargeOutstanding(c) === 0) return c.waivedReason ? "waived" : "paid";
  if (c.lateFeeCents > 0) return "late_fee_applied";
  if (state.todayIso > graceEnds(state, c.period)) return "overdue";
  if (chargePaid(c) > 0) return "partial";
  return "due";
}

export function isOverdue(state: AdminState, c: RentCharge): boolean {
  return chargeOutstanding(c) > 0 && state.todayIso > graceEnds(state, c.period);
}

export function leaseBalance(state: AdminState, leaseId: string): number {
  return state.rent.filter((c) => c.leaseId === leaseId).reduce((a, c) => a + chargeOutstanding(c), 0);
}

export function leaseHasOverdue(state: AdminState, leaseId: string): boolean {
  return state.rent.some((c) => c.leaseId === leaseId && isOverdue(state, c));
}

export function ledgerPeriods(state: AdminState): string[] {
  return [...new Set(state.rent.map((c) => c.period))].sort().reverse();
}

export function currentPeriod(state: AdminState): string {
  return periodOf(state.todayIso);
}

export type RentFilter = "" | "paid" | "partial" | "due" | "overdue";

export function ledgerRows(state: AdminState, scope: Scope, period: string, filter: RentFilter): RentCharge[] {
  return state.rent
    .filter((c) => c.period === period && inScope(scope, lease(state, c.leaseId)?.buildingId ?? "all"))
    .filter((c) => {
      if (!filter) return true;
      const st = chargeStatus(state, c);
      if (filter === "overdue") return st === "overdue" || st === "late_fee_applied";
      return st === filter;
    });
}

export function ledgerTotals(state: AdminState, scope: Scope, period: string) {
  const rows = ledgerRows(state, scope, period, "");
  const expected = rows.reduce((a, c) => a + chargeExpected(c), 0);
  const collected = rows.reduce((a, c) => a + Math.min(chargePaid(c), chargeExpected(c)), 0);
  return {
    count: rows.length,
    expected,
    collected,
    outstanding: expected - collected,
    openCount: rows.filter((c) => chargeOutstanding(c) > 0).length,
  };
}

export function rentHistory(state: AdminState, scope: Scope, months = 6) {
  const cur = currentPeriod(state);
  const out: { period: string; label: string; expected: number; collected: number; toDate: boolean }[] = [];
  for (let i = months - 1; i >= 0; i -= 1) {
    const p = addMonths(cur, -i);
    const t = ledgerTotals(state, scope, p);
    out.push({ period: p, label: fmtDate(`${p}-01`, { month: "short" }), expected: t.expected, collected: t.collected, toDate: p === cur });
  }
  return out;
}

/* ---------------- payments ---------------- */

export function refundable(p: AdminPayment): number {
  if (p.status !== "paid" && p.status !== "captured" && p.status !== "partially_refunded") return 0;
  return Math.max(0, p.amountCents - p.refundedCents);
}

export function holdHoursLeft(state: AdminState, deadline: string | null): number | null {
  return deadline ? hoursBetween(nowLocal(state.todayIso), deadline) : null;
}

/* ---------------- bookings ---------------- */

const ACTIVE_BOOKING = new Set(["requested", "pending_approval", "approved"]);

type BookingSlot = Pick<AdminBooking, "buildingId" | "spaceId" | "dateIso" | "startHour" | "durationHours">;

export function bookingEnd(b: Pick<BookingSlot, "startHour" | "durationHours">): number {
  return b.startHour + b.durationHours;
}

/** Approved bookings overlapping `b` (same building, space and day). */
export function bookingConflicts(state: AdminState, b: BookingSlot & { id?: string }): AdminBooking[] {
  return state.bookings.filter(
    (x) =>
      x.id !== b.id &&
      x.status === "approved" &&
      x.buildingId === b.buildingId &&
      x.spaceId === b.spaceId &&
      x.dateIso === b.dateIso &&
      x.startHour < bookingEnd(b) &&
      b.startHour < bookingEnd(x)
  );
}

export function blockedFor(state: AdminState, b: Pick<BookingSlot, "spaceId" | "dateIso">): { dateIso: string; reason: string } | undefined {
  return space(state, b.spaceId)?.blocked.find((d) => d.dateIso === b.dateIso);
}

export function bookingVars(state: AdminState, b: AdminBooking) {
  const total = b.quote?.totalCents ?? 0;
  const p = payment(state, b.paymentId);
  return {
    d: b.approvalDeadline ? fmtShort(b.approvalDeadline) : "",
    chg: total ? ` — charged ${money(total)}` : "",
    cap: total ? " · captured" : "",
    rel: p ? " — hold released" : "",
    rel2: p ? " · released" : "",
  };
}

export function bookingNeedsStaff(b: AdminBooking): boolean {
  return needsStaff("booking", b.status);
}

/* ---------------- keys ---------------- */

export function keySlaDue(state: AdminState, k: AdminKeyRequest): string | null {
  return k.paidIso ? addBusinessDays(k.paidIso, state.policies.keySlaBusinessDays) : null;
}

/** True when a paid key request reached (or passed) its business-day SLA. */
export function keyUrgent(state: AdminState, k: AdminKeyRequest): boolean {
  const due = keySlaDue(state, k);
  return k.status === "paid_pending_pickup" && !!due && state.todayIso >= due;
}

export function daysAgo(state: AdminState, iso: string): string {
  const d = daysBetween(iso, state.todayIso);
  if (d <= 0) return "today";
  return `${d} day${d === 1 ? "" : "s"} ago`;
}

/* ---------------- renewals ---------------- */

export function renewalVars(r: AdminRenewal) {
  const signed = r.offer.signing.signers.filter((x) => x.signed).length;
  const visit = r.offer.signing.visit;
  return {
    x: `${signed}/${r.offer.signing.signers.length}`,
    d: visit ? fmtShort(visit.dateIso) : "",
    est: r.offer.estOfferLabel,
  };
}

export function renewalNeedsStaff(r: AdminRenewal): boolean {
  return needsStaff("renewal", r.offer.stage) && r.offer.stage !== "declined";
}

export function renewalForLease(state: AdminState, leaseId: string): AdminRenewal | undefined {
  return state.renewals.find((r) => r.leaseId === leaseId);
}

/* ---------------- announcements ---------------- */

export function announcementStatus(state: AdminState, a: AdminAnnouncement): AnnouncementEffectiveStatus {
  if (a.status === "scheduled" && a.publishIso <= state.todayIso) {
    return a.expireIso && a.expireIso < state.todayIso ? "expired" : "published";
  }
  if (a.status === "published" && a.expireIso && a.expireIso < state.todayIso) return "expired";
  return a.status;
}

export function audienceLabel(state: AdminState, a: AdminAnnouncement): string {
  const b = a.audience.buildings;
  const names = b === "all" ? "All buildings" : b.map((id) => building(state, id)?.name ?? id).join(", ");
  return a.audience.floors ? `${names} · Floors ${a.audience.floors[0]}–${a.audience.floors[1]}` : names;
}

export function announcementVisibleTo(state: AdminState, a: AdminAnnouncement, residentId: string): boolean {
  const ctx = residentContext(state, residentId);
  if (!ctx) return false;
  if (announcementStatus(state, a) !== "published") return false;
  const b = a.audience.buildings;
  if (b !== "all" && !b.includes(ctx.building.id)) return false;
  if (a.audience.floors) {
    const floor = parseInt(ctx.unit, 10);
    if (floor < a.audience.floors[0] || floor > a.audience.floors[1]) return false;
  }
  return true;
}

export function announcementInScope(scope: Scope, a: AdminAnnouncement): boolean {
  const b = a.audience.buildings;
  if (b === "all") return true;
  return b.some((id) => inScope(scope, id));
}

/* ---------------- spaces ---------------- */

export function currentPricing(state: AdminState, s: AdminSpace) {
  const live = s.pricing.filter((p) => p.effectiveIso <= state.todayIso);
  return live.length ? live[live.length - 1] : (s.pricing[0] ?? null);
}

export function scheduledPricing(state: AdminState, s: AdminSpace) {
  return s.pricing.filter((p) => p.effectiveIso > state.todayIso);
}

export function currentAgreement(s: AdminSpace) {
  const pub = s.agreements.filter((a) => a.status === "published");
  return pub.length ? pub[pub.length - 1] : null;
}

/* ---------------- documents ---------------- */

export function documentInScope(state: AdminState, scope: Scope, d: { buildings: AdminState["documents"][number]["buildings"]; leaseId: string | null }): boolean {
  if (d.leaseId) return inScope(scope, lease(state, d.leaseId)?.buildingId ?? "all");
  const b = d.buildings;
  if (!b || b === "all") return scope.selected === "all" || scopeIncludes(scope.profile.buildings, scope.selected);
  return b.some((id) => inScope(scope, id));
}

export function documentsForResident(state: AdminState, residentId: string) {
  const ctx = residentContext(state, residentId);
  if (!ctx) return [];
  return state.documents.filter(
    (d) =>
      d.visible &&
      (d.leaseId === ctx.lease.id ||
        (d.group === "bld" && (d.buildings === "all" || (Array.isArray(d.buildings) && d.buildings.includes(ctx.building.id)))))
  );
}

/* ---------------- feedback ---------------- */

/** Front-desk staff never see anonymous messages (reference rule). */
export function visibleFeedback(state: AdminState, scope: Scope) {
  return state.feedback.filter(
    (f) => inScope(scope, f.buildingId) && (scope.profile.role !== "staff" || f.sender.kind !== "anonymous")
  );
}

/* ---------------- counts, KPIs, tasks ---------------- */

export function counts(state: AdminState, scope: Scope) {
  const bk = state.bookings.filter((b) => inScope(scope, b.buildingId));
  const now = nowLocal(state.todayIso);
  return {
    bookings: bk.filter(bookingNeedsStaff).length,
    holds48: bk.filter((b) => b.status === "pending_approval" && b.approvalDeadline && hoursBetween(now, b.approvalDeadline) <= 48).length,
    keys: state.keys.filter((k) => inScope(scope, k.buildingId) && k.status === "paid_pending_pickup").length,
    renew: state.renewals.filter((r) => inScope(scope, lease(state, r.leaseId)?.buildingId ?? "all") && renewalNeedsStaff(r) && r.offer.stage !== "not_due").length,
    feedback: visibleFeedback(state, scope).filter((f) => f.status === "new").length,
    overdue: state.leases.filter((l) => inScope(scope, l.buildingId) && leaseHasOverdue(state, l.id)).length,
  };
}

export function unitsInScope(state: AdminState, scope: Scope) {
  return state.units.filter((u) => inScope(scope, u.buildingId));
}

export function occupancy(state: AdminState, scope: Scope) {
  const units = unitsInScope(state, scope);
  const leased = units.filter((u) => u.status !== "vacant").length;
  return { units: units.length, leased, pct: units.length ? Math.round((leased / units.length) * 100) : 0 };
}

export function leasesEndingWithin(state: AdminState, scope: Scope, days: number): AdminLease[] {
  return state.leases.filter((l) => {
    if (!inScope(scope, l.buildingId) || l.status === "former") return false;
    const d = daysBetween(state.todayIso, l.endIso);
    return d >= 0 && d <= days;
  });
}

export function kpis(state: AdminState, scope: Scope) {
  const c = counts(state, scope);
  const occ = occupancy(state, scope);
  const rent = ledgerTotals(state, scope, currentPeriod(state));
  return {
    ...c,
    occupancy: occ,
    rent,
    rentPct: rent.expected ? Math.round((rent.collected / rent.expected) * 100) : 0,
    ending90: leasesEndingWithin(state, scope, 90).length,
  };
}

export type TaskIcon = "cal" | "key" | "renew" | "chat" | "ledger";

export interface StaffTask {
  id: string;
  urgent: boolean;
  weight: number;
  icon: TaskIcon;
  title: string;
  sub: string;
  /** Drawer to open, if any. */
  open?: { kind: "booking" | "key"; id: string };
  href: string;
  action?: { kind: "approve-booking" | "keys-ready"; id: string; label: string; cap: "approve" | "keys" };
}

export function tasks(state: AdminState, scope: Scope): StaffTask[] {
  const T: StaffTask[] = [];
  const now = nowLocal(state.todayIso);
  for (const b of state.bookings.filter((x) => inScope(scope, x.buildingId))) {
    const sp = space(state, b.spaceId);
    const who = residentName(state, b.residentId);
    if (b.status === "pending_approval" && b.approvalDeadline) {
      const h = hoursBetween(now, b.approvalDeadline);
      T.push({
        id: `t-${b.id}`,
        urgent: h <= 48,
        weight: h,
        icon: "cal",
        title: `Approve ${sp?.name ?? "space"} · ${fmtShort(b.dateIso)}`,
        sub: `${who} · hold ${money(b.quote?.totalCents ?? 0, false)} · ${h > 0 ? `expires in ${h} h` : "hold window passed"}`,
        open: { kind: "booking", id: b.id },
        href: `/admin/bookings?open=${b.id}`,
        action: { kind: "approve-booking", id: b.id, label: "Approve", cap: "approve" },
      });
    } else if (b.status === "requested") {
      T.push({
        id: `t-${b.id}`,
        urgent: false,
        weight: 100,
        icon: "cal",
        title: `Review ${sp?.name ?? "space"} request`,
        sub: `${who} · ${fmtShort(b.dateIso)} · free space`,
        open: { kind: "booking", id: b.id },
        href: `/admin/bookings?open=${b.id}`,
        action: { kind: "approve-booking", id: b.id, label: "Approve", cap: "approve" },
      });
    }
  }
  for (const k of state.keys.filter((x) => inScope(scope, x.buildingId) && x.status === "paid_pending_pickup")) {
    const d = k.paidIso ? daysBetween(k.paidIso, state.todayIso) : 0;
    T.push({
      id: `t-${k.id}`,
      urgent: keyUrgent(state, k),
      weight: 60 - d * 10,
      icon: "key",
      title: `Prepare ${k.quantity} × ${k.keyType.toLowerCase()}`,
      sub: `${residentName(state, k.residentId)} · paid ${k.paidIso ? daysAgo(state, k.paidIso) : "—"} · due ${fmtShort(keySlaDue(state, k) ?? state.todayIso)} (${state.policies.keySlaBusinessDays} business days)`,
      open: { kind: "key", id: k.id },
      href: `/admin/extra-keys?open=${k.id}`,
      action: { kind: "keys-ready", id: k.id, label: "Mark ready", cap: "keys" },
    });
  }
  for (const r of state.renewals) {
    const l = lease(state, r.leaseId);
    if (!l || !inScope(scope, l.buildingId) || !renewalNeedsStaff(r)) continue;
    const who = residentName(state, r.residentId);
    const b = building(state, l.buildingId);
    if (r.offer.stage === "not_due") {
      const left = daysBetween(state.todayIso, l.endIso);
      if (left > state.policies.renewalLeadDays) continue;
      T.push({ id: `t-${r.id}`, urgent: left <= 90, weight: 70, icon: "renew", title: `Create renewal offer · ${b?.name ?? ""} ${unitLabel(l)}`, sub: `${who} · lease ends in ${left} days`, href: `/admin/renewals?create=${r.id}` });
      continue;
    }
    T.push({
      id: `t-${r.id}`,
      urgent: r.offer.stage === "countersign",
      weight: 80,
      icon: "renew",
      title: `${staffLabel("renewal", r.offer.stage, renewalVars(r))} · ${r.id}`,
      sub: `${who} · ${b?.name ?? ""} ${unitLabel(l)}`,
      href: `/admin/renewals/${r.id}`,
    });
  }
  for (const f of visibleFeedback(state, scope).filter((x) => x.status === "new")) {
    T.push({
      id: `t-${f.id}`,
      urgent: false,
      weight: 120,
      icon: "chat",
      title: `New feedback · ${f.topic}`,
      sub: `${f.sender.kind === "anonymous" ? "Anonymous" : residentName(state, f.sender.residentId)} · ${"★".repeat(f.rating)}`,
      href: `/admin/feedback?status=new`,
    });
  }
  return T.sort((a, b) => Number(b.urgent) - Number(a.urgent) || a.weight - b.weight);
}

/** Active bookings in scope, grouped by ISO date and sorted by start hour. */
export function bookingsByDate(state: AdminState, scope: Scope): Map<string, AdminBooking[]> {
  const out = new Map<string, AdminBooking[]>();
  for (const b of state.bookings) {
    if (!inScope(scope, b.buildingId) || !ACTIVE_BOOKING.has(b.status)) continue;
    const list = out.get(b.dateIso);
    if (list) list.push(b);
    else out.set(b.dateIso, [b]);
  }
  for (const list of out.values()) list.sort((a, b) => a.startHour - b.startHour);
  return out;
}

export function week(state: AdminState, scope: Scope, startIso = state.todayIso) {
  const out: { iso: string; items: AdminBooking[] }[] = [];
  for (let i = 0; i < 7; i += 1) {
    const iso = addDays(startIso, i);
    out.push({
      iso,
      items: state.bookings
        .filter((b) => inScope(scope, b.buildingId) && b.dateIso === iso && ACTIVE_BOOKING.has(b.status))
        .sort((a, b) => a.startHour - b.startHour),
    });
  }
  return out;
}

/* ---------------- residents ---------------- */

export interface ResidentFilters {
  q: string;
  status: "" | "active" | "notice" | "invited" | "former";
  balance: "" | "ok" | "due";
  autopay: "" | "true" | "false";
}

export interface ResidentRow {
  resident: AdminResident;
  lease: AdminLease;
  building: AdminBuilding;
  unit: string;
  co: AdminResident[];
  balance: number;
  renewal: AdminRenewal | undefined;
}

export function residentRows(state: AdminState, scope: Scope, f: ResidentFilters): ResidentRow[] {
  const q = f.q.trim().toLowerCase();
  const rows: ResidentRow[] = [];
  for (const r of state.residents.filter((x) => x.isPrimary)) {
    const ctx = residentContext(state, r.id);
    if (!ctx || !inScope(scope, ctx.building.id)) continue;
    const co = coResidents(state, ctx.lease.id);
    const row: ResidentRow = { ...ctx, co, balance: leaseBalance(state, ctx.lease.id), renewal: renewalForLease(state, ctx.lease.id) };
    if (q) {
      const hay = [r.fullName, ...co.map((c) => c.fullName), r.email ?? "", ctx.unit, ctx.lease.accountNumber, ctx.building.name].join(" ").toLowerCase();
      if (!hay.includes(q)) continue;
    }
    if (f.status) {
      if (f.status === "invited" ? r.portal !== "invited" : ctx.lease.status !== f.status) continue;
    }
    if (f.balance === "due" && !row.balance) continue;
    if (f.balance === "ok" && row.balance) continue;
    if (f.autopay && String(ctx.lease.autopay) !== f.autopay) continue;
    rows.push(row);
  }
  return rows;
}

/** Derived "what the resident sees now" preview items (not the real portal). */
export function residentPreview(state: AdminState, residentId: string) {
  const ctx = residentContext(state, residentId);
  if (!ctx) return null;
  const balance = leaseBalance(state, ctx.lease.id);
  const overdue = leaseHasOverdue(state, ctx.lease.id);
  const ren = renewalForLease(state, ctx.lease.id);
  const anns = state.announcements.filter((a) => announcementVisibleTo(state, a, residentId));
  const nextDue = `${addMonths(currentPeriod(state), 1)}-01`;
  const bookings = state.bookings.filter((b) => b.residentId === residentId);
  const keys = state.keys.filter((k) => k.residentId === residentId);
  return {
    ...ctx,
    balance,
    overdue,
    nextDue,
    renewalLabel: ren ? residentLabel("renewal", ren.offer.stage, renewalVars(ren)) : null,
    renewal: ren,
    announcements: anns,
    documents: documentsForResident(state, residentId),
    bookings: bookings.map((b) => ({ booking: b, label: residentLabel("booking", b.status, bookingVars(state, b)) })),
    keys: keys.map((k) => ({ key: k, label: residentLabel("key", k.status) })),
    feedback: state.feedback.filter((f) => f.sender.kind === "resident" && f.sender.residentId === residentId),
  };
}

export function canMutate(profile: DemoProfile): boolean {
  return profile.role !== "readonly";
}

export { can };

/* ---------------- formatting ---------------- */

export function money(cents: number, decimals = true): string {
  const neg = cents < 0;
  const abs = Math.abs(cents) / 100;
  const s = abs.toLocaleString("en-US", { minimumFractionDigits: decimals ? 2 : 0, maximumFractionDigits: decimals ? 2 : 0 });
  return `${neg ? "−" : ""}$${s}`;
}

export { STATUS };
