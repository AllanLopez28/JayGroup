// Commands of the staff-panel simulator. Every command is a pure function:
// (state, context, input) → new state + message, or an error. Nothing here talks to
// a payment gateway, a repository, the resident portal or a mail server. The "capability"
// checks are DEMO restrictions in the browser, not authorization.

import { buildRenewalOption } from "@/lib/admin/adapters";
import { actorOf, can, isStaffEmail, scopeIncludes } from "@/lib/admin/demo-profiles";
import * as sel from "@/lib/admin/selectors";
import {
  addBusinessDays,
  addDays,
  addMonths,
  daysBetween,
  fmtDate,
  fmtHour,
  fmtPeriod,
  fmtShort,
  isIsoDate,
  nowLocal,
  periodOf,
  stampLocal,
} from "@/lib/admin/time";
import type {
  AdminAnnouncement,
  AdminBooking,
  AdminDocument,
  AdminKeyRequest,
  AdminPayment,
  AdminRenewal,
  AdminState,
  AnnouncementAudience,
  AnnouncementIcon,
  AuditEntity,
  BuildingScope,
  Capability,
  CommandContext,
  CommandResult,
  FeedbackStatus,
  LeaseStatus,
  Policies,
  PortalAccess,
  RentMethod,
  SpacePricingVersion,
  StaffRole,
} from "@/lib/admin/types";
import {
  acceptOfferTransition,
  approveUploadTransition,
  chooseMethodTransition,
  completeVisitTransition,
  confirmVisitTransition,
  countersignTransition,
  declineOfferTransition,
  markEsignSentTransition,
  recordSignerSignedTransition,
  requestChangesTransition,
  requestVisitTransition,
  uploadLeaseTransition,
  type TransitionResult,
} from "@/lib/renewals/state";
import type { RenewalOffer, SigningMethod } from "@/lib/renewals/types";

/* ================= infrastructure ================= */

class Fail extends Error {}

export interface Fx {
  stamp: string;
  actor: string;
  fail(message: string): never;
  id(prefix: string): string;
  scope(buildingId: string): void;
  audit(entity: AuditEntity, refId: string, action: string, buildingId: string | "all", change?: string | null): void;
  mail(to: string | null | undefined, subject: string, body: string, source: string): void;
  template(id: string, vars: Record<string, string>): { subject: string; body: string };
}

type Out<T> = string | { message: string; value: T };

export const CAPABILITY_LABEL: Record<Capability, string> = {
  money: "view money",
  edit: "edit records",
  approve: "approve requests",
  refund: "issue refunds",
  keys: "manage keys",
  renew: "manage renewals",
  publish: "publish announcements",
  system: "change settings",
  demo: "use demo tools",
};

function run<T = undefined>(
  state: AdminState,
  ctx: CommandContext,
  cap: Capability | null,
  fn: (d: AdminState, fx: Fx) => Out<T>
): CommandResult<T> {
  if (cap && !can(ctx.profile, cap)) {
    return { ok: false, error: `Your demo profile (${ctx.profile.roleLabel}) can't ${CAPABILITY_LABEL[cap]}.` };
  }
  const d = structuredClone(state);
  const stamp = stampLocal(d.todayIso, ctx.now ?? new Date());
  const actor = actorOf(ctx.profile);
  const fx: Fx = {
    stamp,
    actor,
    fail(message) {
      throw new Fail(message);
    },
    id(prefix) {
      d.seq += 1;
      return `${prefix}-${d.seq}`;
    },
    scope(buildingId) {
      if (!scopeIncludes(ctx.profile.buildings, buildingId)) {
        throw new Fail("This record is outside the buildings of your demo profile.");
      }
    },
    audit(entity, refId, action, buildingId, change = null) {
      d.audit.unshift({ id: fx.id("AU"), atIso: stamp, actor, entity, refId, action, change, buildingId });
    },
    mail(to, subject, body, source) {
      const ok = !!to && (to.includes("@") || to.startsWith("All residents"));
      d.outbox.unshift({
        id: fx.id("OB"),
        to: to || "(no e-mail on file)",
        subject,
        body,
        source,
        createdIso: stamp,
        status: ok ? "sent" : "failed",
        attempts: 1,
      });
    },
    template(id, vars) {
      const t = d.templates.find((x) => x.id === id);
      const fill = (s: string) => s.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? "");
      return t ? { subject: fill(t.subject), body: fill(t.body) } : { subject: id, body: "" };
    },
  };
  try {
    const out = fn(d, fx);
    return typeof out === "string" ? { ok: true, state: d, message: out } : { ok: true, state: d, message: out.message, value: out.value };
  } catch (e) {
    if (e instanceof Fail) return { ok: false, error: e.message };
    if (e instanceof Error && e.message.startsWith("Invalid renewal transition")) {
      return { ok: false, error: "That step is not allowed from the current renewal stage." };
    }
    throw e;
  }
}

const money = sel.money;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function need<T>(fx: Fx, v: T | undefined | null, what: string): T {
  if (v === undefined || v === null) return fx.fail(`${what} not found.`);
  return v;
}

function text(fx: Fx, v: string | undefined, what: string, max = 2000): string {
  const t = (v ?? "").trim();
  if (!t) return fx.fail(`${what} is required.`);
  if (t.length > max) return fx.fail(`${what} must be ${max} characters or fewer.`);
  return t;
}

function cents(fx: Fx, v: number, what: string, allowZero = false): number {
  if (!Number.isFinite(v) || !Number.isInteger(v) || v < 0 || (!allowZero && v === 0)) {
    fx.fail(`${what} must be a positive amount.`);
  }
  return v;
}

function payEvent(d: AdminState, p: AdminPayment, label: string, at: string) {
  p.events.push({ atIso: at, label, ref: `evt_demo_${p.id.slice(4)}_${p.events.length + 1}` });
  void d;
}

function primaryEmail(d: AdminState, residentId: string): string | null {
  return d.residents.find((r) => r.id === residentId)?.email ?? null;
}

/* ================= residents & buildings ================= */

export interface NewResidentInput {
  buildingId: string;
  unitLabel: string;
  fullName: string;
  email: string;
  phone: string;
  leaseStartIso: string;
  leaseEndIso: string;
  rentCents: number;
  accountNumber: string;
  coResidentName?: string;
  coResidentEmail?: string;
}

function insertResident(d: AdminState, fx: Fx, input: NewResidentInput): string {
  fx.scope(input.buildingId);
  const b = need(fx, d.buildings.find((x) => x.id === input.buildingId), "Building");
  if (b.inDevelopment) return fx.fail(`${b.name} is in development and has no leasable units yet.`);
  const label = text(fx, input.unitLabel, "Unit", 6).toUpperCase();
  if (!/^\d{1,2}[A-Z]{0,2}$/.test(label)) return fx.fail("Unit must look like 14C.");
  const name = text(fx, input.fullName, "Full name", 80);
  const email = input.email.trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return fx.fail(`Invalid e-mail for ${name}.`);
  if (d.residents.some((r) => r.email?.toLowerCase() === email)) return fx.fail(`${email} already belongs to a resident.`);
  if (!isIsoDate(input.leaseStartIso) || !isIsoDate(input.leaseEndIso)) return fx.fail("Lease dates are required.");
  if (input.leaseEndIso <= input.leaseStartIso) return fx.fail("Lease end must be after lease start.");
  cents(fx, input.rentCents, "Monthly rent");
  const acct = text(fx, input.accountNumber, "Account number", 20).toUpperCase();
  if (!/^JG-\d{6}$/.test(acct)) return fx.fail("Account number must look like JG-104827.");
  if (d.leases.some((l) => l.accountNumber === acct)) return fx.fail(`Account ${acct} already exists.`);
  const unitId = `${b.id}:${label}`;
  const unit = d.units.find((u) => u.id === unitId);
  if (unit && unit.status !== "vacant") return fx.fail(`Unit ${label} at ${b.name} is not vacant.`);

  const residentId = fx.id("res").replace("-", "");
  const leaseId = `lease-${residentId}`;
  d.leases.push({
    id: leaseId,
    buildingId: b.id,
    unitId,
    accountNumber: acct,
    startIso: input.leaseStartIso,
    endIso: input.leaseEndIso,
    rentCents: input.rentCents,
    depositCents: input.rentCents,
    autopay: false,
    bankLabel: null,
    status: "active",
  });
  if (unit) {
    unit.status = "occupied";
    unit.leaseId = leaseId;
  } else {
    d.units.push({ id: unitId, buildingId: b.id, label, floor: parseInt(label, 10), status: "occupied", leaseId });
  }
  d.residents.push({ id: residentId, leaseId, isPrimary: true, fullName: name, email, phone: input.phone.trim() || null, portal: "invited", lastVisitIso: null });
  if (input.coResidentName?.trim()) {
    const coEmail = input.coResidentEmail?.trim().toLowerCase() || null;
    if (coEmail && !EMAIL_RE.test(coEmail)) return fx.fail("Invalid co-resident e-mail.");
    d.residents.push({ id: `${residentId}c`, leaseId, isPrimary: false, fullName: input.coResidentName.trim(), email: coEmail, phone: null, portal: "invited", lastVisitIso: null });
    if (coEmail) fx.mail(coEmail, "Activate your resident portal account", "Welcome to the resident portal (demo invite link).", "Invite");
  }
  // Rent for the current period, if the lease already started.
  const p = periodOf(d.todayIso);
  if (periodOf(input.leaseStartIso) <= p && periodOf(input.leaseEndIso) >= p) {
    d.rent.push({ id: `RC-${p}-${residentId}`, leaseId, period: p, rentCents: input.rentCents, lateFeeCents: 0, waivedReason: null, payments: [] });
  }
  fx.mail(email, "Activate your resident portal account", `Hi ${name.split(" ")[0]},\n\nWelcome to the resident portal (demo invite link).`, "Invite");
  fx.audit("resident", residentId, `Added resident ${name} · ${b.name} ${label}`, b.id, "— → invited");
  return residentId;
}

export function addResident(state: AdminState, ctx: CommandContext, input: NewResidentInput) {
  return run<string>(state, ctx, "edit", (d, fx) => {
    const id = insertResident(d, fx, input);
    return { message: `${input.fullName.trim()} added · portal invite queued (simulated)`, value: id };
  });
}

/** Imports rows already parsed and validated by the CSV preview. Invalid rows are skipped. */
export function importResidents(state: AdminState, ctx: CommandContext, rows: NewResidentInput[]) {
  return run<{ imported: number; skipped: string[] }>(state, ctx, "edit", (d, fx) => {
    const skipped: string[] = [];
    let imported = 0;
    for (const row of rows) {
      const snapshot = structuredClone(d);
      try {
        insertResident(d, fx, row);
        imported += 1;
      } catch (e) {
        if (!(e instanceof Fail)) throw e;
        Object.assign(d, snapshot);
        skipped.push(`${row.fullName || "Row"}: ${e.message}`);
      }
    }
    if (!imported) return fx.fail(skipped[0] ?? "No valid rows to import.");
    fx.audit("resident", "csv-import", `Imported ${imported} resident${imported === 1 ? "" : "s"} from CSV`, "all");
    return { message: `${imported} imported${skipped.length ? ` · ${skipped.length} skipped` : ""}`, value: { imported, skipped } };
  });
}

export function editResident(
  state: AdminState,
  ctx: CommandContext,
  residentId: string,
  patch: { fullName: string; email: string; phone: string }
) {
  return run(state, ctx, "edit", (d, fx) => {
    const r = need(fx, d.residents.find((x) => x.id === residentId), "Resident");
    const bId = sel.residentBuildingId(d, residentId);
    fx.scope(bId);
    const name = text(fx, patch.fullName, "Full name", 80);
    const email = patch.email.trim().toLowerCase();
    if (email && !EMAIL_RE.test(email)) return fx.fail("Invalid e-mail.");
    if (email && d.residents.some((x) => x.id !== r.id && x.email?.toLowerCase() === email)) return fx.fail(`${email} already belongs to another resident.`);
    const changes: string[] = [];
    if (r.fullName !== name) changes.push("name");
    if ((r.email ?? "") !== email) changes.push("e-mail");
    if ((r.phone ?? "") !== patch.phone.trim()) changes.push("phone");
    if (!changes.length) return "No changes";
    r.fullName = name;
    r.email = email || null;
    r.phone = patch.phone.trim() || null;
    fx.audit("resident", r.id, `Edited ${changes.join(", ")}`, bId);
    return "Resident updated";
  });
}

export function setPortalAccess(state: AdminState, ctx: CommandContext, residentId: string, access: PortalAccess) {
  return run(state, ctx, "edit", (d, fx) => {
    const r = need(fx, d.residents.find((x) => x.id === residentId), "Resident");
    const bId = sel.residentBuildingId(d, residentId);
    fx.scope(bId);
    if (r.portal === access) return "No changes";
    fx.audit("resident", r.id, `Portal access ${access === "disabled" ? "disabled" : "enabled"} (simulated)`, bId, `${r.portal} → ${access}`);
    r.portal = access;
    return access === "disabled" ? "Portal access disabled (simulated)" : "Portal access restored (simulated)";
  });
}

export function resendInvite(state: AdminState, ctx: CommandContext, residentId: string) {
  return run(state, ctx, "edit", (d, fx) => {
    const r = need(fx, d.residents.find((x) => x.id === residentId), "Resident");
    const bId = sel.residentBuildingId(d, residentId);
    fx.scope(bId);
    if (r.portal !== "invited") return fx.fail("This resident already activated the portal.");
    if (!r.email) return fx.fail("No e-mail on file. Add one first.");
    fx.mail(r.email, "Activate your resident portal account", "Welcome to the resident portal (demo invite link).", "Invite");
    fx.audit("resident", r.id, "Resent portal invite", bId);
    return `Invite sent to ${r.email} (simulated)`;
  });
}

export function messageResident(state: AdminState, ctx: CommandContext, residentId: string, subject: string, body: string) {
  return run(state, ctx, "edit", (d, fx) => {
    const r = need(fx, d.residents.find((x) => x.id === residentId), "Resident");
    const bId = sel.residentBuildingId(d, residentId);
    fx.scope(bId);
    const s = text(fx, subject, "Subject", 120);
    const b = text(fx, body, "Message", 4000);
    if (!r.email) return fx.fail("No e-mail on file.");
    fx.mail(r.email, s, b, "Message");
    fx.audit("resident", r.id, `Sent message “${s}”`, bId);
    return "Message added to Outbox (simulated, not delivered)";
  });
}

export function setLeaseStatus(state: AdminState, ctx: CommandContext, leaseId: string, status: LeaseStatus) {
  return run(state, ctx, "edit", (d, fx) => {
    const l = need(fx, d.leases.find((x) => x.id === leaseId), "Lease");
    fx.scope(l.buildingId);
    if (l.status === status) return "No changes";
    fx.audit("resident", leaseId, "Lease status changed", l.buildingId, `${l.status} → ${status}`);
    l.status = status;
    const unit = d.units.find((u) => u.id === l.unitId);
    if (unit) {
      unit.status = status === "former" ? "vacant" : status === "active" ? "occupied" : "notice";
      unit.leaseId = status === "former" ? null : l.id;
    }
    return "Lease status updated";
  });
}

export function toggleAutopay(state: AdminState, ctx: CommandContext, leaseId: string) {
  return run(state, ctx, "edit", (d, fx) => {
    const l = need(fx, d.leases.find((x) => x.id === leaseId), "Lease");
    fx.scope(l.buildingId);
    l.autopay = !l.autopay;
    l.bankLabel = l.autopay ? "Bank on file (demo)" : null;
    fx.audit("rent", leaseId, `Autopay ${l.autopay ? "enabled" : "disabled"} (simulated)`, l.buildingId);
    return l.autopay ? "Autopay enabled (simulated)" : "Autopay disabled (simulated)";
  });
}

export function editBuilding(
  state: AdminState,
  ctx: CommandContext,
  buildingId: string,
  patch: { managerName: string; teamPhone: string; teamEmail: string }
) {
  return run(state, ctx, "edit", (d, fx) => {
    const b = need(fx, d.buildings.find((x) => x.id === buildingId), "Building");
    fx.scope(b.id);
    const manager = text(fx, patch.managerName, "Manager", 60);
    const phone = text(fx, patch.teamPhone, "Team phone", 30);
    const email = patch.teamEmail.trim();
    if (!EMAIL_RE.test(email)) return fx.fail("Invalid team e-mail.");
    b.managerName = manager;
    b.teamPhone = phone;
    b.teamEmail = email;
    fx.audit("building", b.id, "Edited building team contact", b.id);
    return `${b.name} updated`;
  });
}

/* ================= rent ================= */

export function recordRentPayment(
  state: AdminState,
  ctx: CommandContext,
  chargeId: string,
  input: { amountCents: number; method: RentMethod; dateIso: string }
) {
  return run(state, ctx, "edit", (d, fx) => {
    const c = need(fx, d.rent.find((x) => x.id === chargeId), "Charge");
    const l = need(fx, d.leases.find((x) => x.id === c.leaseId), "Lease");
    fx.scope(l.buildingId);
    const out = sel.chargeOutstanding(c);
    if (!out) return fx.fail("This charge is already paid.");
    cents(fx, input.amountCents, "Amount");
    if (input.amountCents > out) return fx.fail(`Amount can't exceed the outstanding ${money(out)}.`);
    if (!isIsoDate(input.dateIso) || input.dateIso > d.todayIso) return fx.fail("Payment date can't be in the future.");
    const before = sel.chargeStatus(d, c);
    c.payments.push({ id: fx.id("RP"), amountCents: input.amountCents, dateIso: input.dateIso, method: input.method });
    fx.audit("rent", c.id, `Recorded ${money(input.amountCents)} ${input.method.toLowerCase()} payment · ${fmtPeriod(c.period)}`, l.buildingId, `${before} → ${sel.chargeStatus(d, c)}`);
    return `${money(input.amountCents)} recorded (no real money moved)`;
  });
}

export function sendRentReminder(state: AdminState, ctx: CommandContext, leaseId: string) {
  return run(state, ctx, "edit", (d, fx) => {
    const l = need(fx, d.leases.find((x) => x.id === leaseId), "Lease");
    fx.scope(l.buildingId);
    const bal = sel.leaseBalance(d, leaseId);
    if (!bal) return fx.fail("This lease has no open balance.");
    const p = sel.primaryOf(d, leaseId);
    const open = d.rent.filter((c) => c.leaseId === leaseId && sel.chargeOutstanding(c) > 0).map((c) => fmtDate(`${c.period}-01`, { month: "long" }));
    const t = fx.template("rent_reminder", { name: p?.fullName.split(" ")[0] ?? "", month: open.join(" & ") });
    fx.mail(p?.email, t.subject, `${t.body}\n\nOpen balance: ${money(bal)}.`, "Rent");
    fx.audit("rent", leaseId, `Sent rent reminder (${money(bal)} open)`, l.buildingId);
    return "Reminder added to Outbox (simulated)";
  });
}

export function waiveLateFee(state: AdminState, ctx: CommandContext, chargeId: string, reason: string) {
  return run(state, ctx, "edit", (d, fx) => {
    const c = need(fx, d.rent.find((x) => x.id === chargeId), "Charge");
    const l = need(fx, d.leases.find((x) => x.id === c.leaseId), "Lease");
    fx.scope(l.buildingId);
    if (!c.lateFeeCents) return fx.fail("This charge has no late fee.");
    const why = text(fx, reason, "Reason", 200);
    const paid = sel.chargePaid(c);
    if (paid > c.rentCents) return fx.fail("The late fee was already paid. Refund it outside the panel.");
    const fee = c.lateFeeCents;
    c.lateFeeCents = 0;
    c.waivedReason = why;
    fx.audit("rent", c.id, `Waived ${money(fee)} late fee · ${fmtPeriod(c.period)}`, l.buildingId, why);
    return `Late fee waived (${money(fee)})`;
  });
}

/** Applies the policy late fee to unpaid rent past the grace period. */
export function runLateFeeCheck(state: AdminState, ctx: CommandContext) {
  return run<number>(state, ctx, "edit", (d, fx) => {
    let n = 0;
    for (const c of d.rent) {
      const l = d.leases.find((x) => x.id === c.leaseId);
      if (!l || !scopeIncludes(ctx.profile.buildings, l.buildingId)) continue;
      if (c.lateFeeCents || c.waivedReason) continue;
      if (sel.chargePaid(c) >= c.rentCents) continue;
      if (d.todayIso <= sel.graceEnds(d, c.period)) continue;
      c.lateFeeCents = d.policies.lateFeeCents;
      n += 1;
      fx.audit("rent", c.id, `Late fee ${money(d.policies.lateFeeCents)} applied · ${fmtPeriod(c.period)}`, l.buildingId, "overdue → late_fee_applied");
    }
    return { message: n ? `Late fee applied to ${n} charge${n === 1 ? "" : "s"}` : "No charges past the grace period without a fee", value: n };
  });
}

/* ================= card payments (simulated) ================= */

export function refundPayment(state: AdminState, ctx: CommandContext, paymentId: string, amountCents: number, reason: string) {
  return run(state, ctx, "refund", (d, fx) => {
    const p = need(fx, d.payments.find((x) => x.id === paymentId), "Payment");
    fx.scope(p.buildingId);
    const max = sel.refundable(p);
    if (!max) return fx.fail("Only paid or captured payments can be refunded.");
    cents(fx, amountCents, "Refund amount");
    if (amountCents > max) return fx.fail(`Refund can't exceed ${money(max)}.`);
    const why = text(fx, reason, "Reason", 200);
    const before = p.status;
    p.refundedCents += amountCents;
    p.status = p.refundedCents >= p.amountCents ? "refunded" : "partially_refunded";
    payEvent(d, p, `Refund ${money(amountCents)} (simulated)`, fx.stamp);
    const k = d.keys.find((x) => x.paymentId === p.id);
    if (k && p.status === "refunded" && k.status !== "picked_up") {
      k.status = "refunded";
      fx.audit("request", k.id, "Key request refunded", k.buildingId, "→ refunded");
    }
    fx.mail(primaryEmail(d, p.residentId), `Refund of ${money(amountCents)} issued`, `We issued a refund of ${money(amountCents)} to your card (demo — no money moved).`, "Payment");
    fx.audit("payment", p.id, `Refund ${money(amountCents)} (simulated)`, p.buildingId, `${before} → ${p.status} · ${why}`);
    return `Refund of ${money(amountCents)} recorded (simulated, no money moved)`;
  });
}

export function expireCheckout(state: AdminState, ctx: CommandContext, paymentId: string) {
  return run(state, ctx, "edit", (d, fx) => {
    const p = need(fx, d.payments.find((x) => x.id === paymentId), "Payment");
    fx.scope(p.buildingId);
    if (p.status !== "pending_payment") return fx.fail("Only pending checkouts can expire.");
    p.status = "expired";
    payEvent(d, p, "checkout.session.expired (simulated)", fx.stamp);
    const k = d.keys.find((x) => x.paymentId === p.id);
    if (k) k.status = "payment_not_completed";
    const b = d.bookings.find((x) => x.paymentId === p.id);
    if (b) b.status = "payment_not_completed";
    fx.audit("payment", p.id, "Checkout expired (simulated)", p.buildingId, "pending_payment → expired");
    return "Checkout marked as expired";
  });
}

export function markDisputeReviewed(state: AdminState, ctx: CommandContext, paymentId: string, note: string) {
  return run(state, ctx, "refund", (d, fx) => {
    const p = need(fx, d.payments.find((x) => x.id === paymentId), "Payment");
    fx.scope(p.buildingId);
    if (!p.needsReview) return fx.fail("This payment has nothing to review.");
    const n = text(fx, note, "Review note", 300);
    p.needsReview = false;
    payEvent(d, p, `Dispute reviewed by staff: ${n}`, fx.stamp);
    fx.audit("payment", p.id, "Dispute marked as reviewed (simulated)", p.buildingId, n);
    return "Marked as reviewed. Respond to the dispute in the real provider later.";
  });
}

/* ================= bookings ================= */

function bookingFor(d: AdminState, fx: Fx, id: string): AdminBooking {
  const b = need(fx, d.bookings.find((x) => x.id === id), "Booking");
  fx.scope(b.buildingId);
  return b;
}

function spaceName(d: AdminState, b: AdminBooking) {
  return d.spaces.find((s) => s.id === b.spaceId)?.name ?? "Space";
}

function releaseHold(d: AdminState, fx: Fx, b: AdminBooking, label: string) {
  const p = b.paymentId ? d.payments.find((x) => x.id === b.paymentId) : undefined;
  if (p && (p.status === "authorized" || p.status === "pending_payment")) {
    const before = p.status;
    p.status = before === "authorized" ? "released" : "expired";
    payEvent(d, p, label, fx.stamp);
    fx.audit("payment", p.id, label, p.buildingId, `${before} → ${p.status}`);
  }
}

export function approveBooking(state: AdminState, ctx: CommandContext, bookingId: string) {
  return run(state, ctx, "approve", (d, fx) => {
    const b = bookingFor(d, fx, bookingId);
    if (b.status !== "pending_approval" && b.status !== "requested") return fx.fail("Only requested or held bookings can be approved.");
    const sp = need(fx, d.spaces.find((s) => s.id === b.spaceId), "Space");
    if (!sp.active) return fx.fail(`${sp.name} is disabled. Enable it in Spaces first.`);
    const blocked = sel.blockedFor(d, b);
    if (blocked) return fx.fail(`${fmtShort(b.dateIso)} is blocked: ${blocked.reason}.`);
    const conflicts = sel.bookingConflicts(d, b);
    if (conflicts.length) return fx.fail(`Conflicts with ${conflicts.map((c) => c.id).join(", ")} (${fmtHour(conflicts[0].startHour)}–${fmtHour(sel.bookingEnd(conflicts[0]))}).`);
    if (b.dateIso < d.todayIso) return fx.fail("The booking date has passed.");
    const p = b.paymentId ? d.payments.find((x) => x.id === b.paymentId) : undefined;
    if (b.status === "pending_approval") {
      if (b.approvalDeadline && b.approvalDeadline < nowLocal(d.todayIso)) return fx.fail("The approval window expired. Release the hold instead.");
      if (!p || p.status !== "authorized") return fx.fail("No authorized card hold to capture.");
      p.status = "captured";
      payEvent(d, p, "Approved by staff", fx.stamp);
      payEvent(d, p, "Captured (simulated)", fx.stamp);
      fx.audit("payment", p.id, `Captured ${money(p.amountCents)} (simulated)`, p.buildingId, "authorized → captured");
    }
    const before = b.status;
    b.status = "approved";
    const name = sel.residentName(d, b.residentId);
    const t = fx.template("booking_approved", { name: name.split(" ")[0], space: sp.name, date: fmtShort(b.dateIso) });
    fx.mail(primaryEmail(d, b.residentId), t.subject, t.body, "Booking");
    fx.audit("request", b.id, `Approved ${sp.name} · ${fmtShort(b.dateIso)}`, b.buildingId, `${before} → approved`);
    return p ? `Approved · ${money(p.amountCents)} captured (simulated)` : "Approved";
  });
}

export function declineBooking(state: AdminState, ctx: CommandContext, bookingId: string, reason: string) {
  return run(state, ctx, "approve", (d, fx) => {
    const b = bookingFor(d, fx, bookingId);
    if (b.status !== "pending_approval" && b.status !== "requested") return fx.fail("Only requested or held bookings can be declined.");
    const why = text(fx, reason, "Reason", 200);
    const before = b.status;
    b.status = "declined";
    b.declineReason = why;
    releaseHold(d, fx, b, "Declined by staff · hold released (simulated)");
    const name = sel.residentName(d, b.residentId);
    const t = fx.template("booking_declined", { name: name.split(" ")[0], space: spaceName(d, b), reason: why });
    fx.mail(primaryEmail(d, b.residentId), t.subject, t.body, "Booking");
    fx.audit("request", b.id, `Declined ${spaceName(d, b)} · ${fmtShort(b.dateIso)}`, b.buildingId, `${before} → declined · ${why}`);
    return b.paymentId ? "Declined · hold released (simulated)" : "Declined";
  });
}

/** Staff-side cancellation using the policy stored in the booking's quote. */
export function cancelBooking(state: AdminState, ctx: CommandContext, bookingId: string, reason: string) {
  return run(state, ctx, "approve", (d, fx) => {
    const b = bookingFor(d, fx, bookingId);
    if (!["requested", "pending_approval", "approved", "pending_payment"].includes(b.status)) return fx.fail("This booking can't be cancelled.");
    const why = text(fx, reason, "Reason", 200);
    const before = b.status;
    b.status = "cancelled";
    b.declineReason = why;
    let msg = "Booking cancelled";
    const p = b.paymentId ? d.payments.find((x) => x.id === b.paymentId) : undefined;
    if (p && p.status === "captured" && b.quote) {
      const free = daysBetween(d.todayIso, b.dateIso) >= b.quote.freeCancellationDays;
      const keep = free ? 0 : Math.min(b.quote.lateCancellationFeeCents, p.amountCents);
      const refund = p.amountCents - p.refundedCents - keep;
      if (refund > 0) {
        p.refundedCents += refund;
        p.status = p.refundedCents >= p.amountCents ? "refunded" : "partially_refunded";
        payEvent(d, p, `Cancellation refund ${money(refund)} (simulated)`, fx.stamp);
        fx.audit("payment", p.id, `Cancellation refund ${money(refund)} (simulated)`, p.buildingId, `captured → ${p.status}`);
      }
      msg = free ? `Cancelled · full refund ${money(refund)} (simulated)` : `Cancelled · ${money(keep)} late-cancellation fee kept, ${money(refund)} refunded (simulated)`;
    } else {
      releaseHold(d, fx, b, "Cancelled · hold released (simulated)");
    }
    fx.mail(primaryEmail(d, b.residentId), `Your ${spaceName(d, b)} booking was cancelled`, `Your booking for ${fmtShort(b.dateIso)} was cancelled. Reason: ${why}.`, "Booking");
    fx.audit("request", b.id, `Cancelled ${spaceName(d, b)} · ${fmtShort(b.dateIso)}`, b.buildingId, `${before} → cancelled · ${why}`);
    return msg;
  });
}

export function toggleChecklist(state: AdminState, ctx: CommandContext, bookingId: string, item: string) {
  return run(state, ctx, "approve", (d, fx) => {
    const b = bookingFor(d, fx, bookingId);
    b.checklist[item] = !b.checklist[item];
    return b.checklist[item] ? "Checked" : "Unchecked";
  });
}

export function addBookingNote(state: AdminState, ctx: CommandContext, bookingId: string, note: string) {
  return run(state, ctx, "approve", (d, fx) => {
    const b = bookingFor(d, fx, bookingId);
    b.notes.push(`${fmtShort(d.todayIso)} · ${ctx.profile.name}: ${text(fx, note, "Note", 300)}`);
    fx.audit("request", b.id, "Added internal note", b.buildingId);
    return "Note added";
  });
}

/** Declines held bookings whose approval window has passed and releases their holds. */
export function releaseExpiredHolds(state: AdminState, ctx: CommandContext) {
  return run<number>(state, ctx, "approve", (d, fx) => {
    const now = nowLocal(d.todayIso);
    let n = 0;
    for (const b of d.bookings) {
      if (b.status !== "pending_approval" || !b.approvalDeadline || b.approvalDeadline >= now) continue;
      if (!scopeIncludes(ctx.profile.buildings, b.buildingId)) continue;
      b.status = "declined";
      b.declineReason = "Approval window expired — hold released";
      releaseHold(d, fx, b, "Approval window expired · hold released (simulated)");
      fx.mail(primaryEmail(d, b.residentId), `Your ${spaceName(d, b)} request expired`, "We couldn't review your request in time. The card hold was released (demo).", "Booking");
      fx.audit("request", b.id, "Hold expired · auto-declined", b.buildingId, "pending_approval → declined");
      n += 1;
    }
    return { message: n ? `${n} expired hold${n === 1 ? "" : "s"} released` : "No expired holds", value: n };
  });
}

/* ================= keys ================= */

function keyFor(d: AdminState, fx: Fx, id: string): AdminKeyRequest {
  const k = need(fx, d.keys.find((x) => x.id === id), "Key request");
  fx.scope(k.buildingId);
  return k;
}

export function markKeysReady(state: AdminState, ctx: CommandContext, keyId: string) {
  return run(state, ctx, "keys", (d, fx) => {
    const k = keyFor(d, fx, keyId);
    if (k.status !== "paid_pending_pickup") return fx.fail("Only paid requests can be marked ready.");
    k.status = "ready_for_pickup";
    const name = sel.residentName(d, k.residentId);
    const t = fx.template("keys_ready", { name: name.split(" ")[0] });
    fx.mail(primaryEmail(d, k.residentId), t.subject, t.body, "Key");
    fx.audit("request", k.id, "Marked keys ready for pickup", k.buildingId, "paid_pending_pickup → ready_for_pickup");
    return "Ready for pickup · resident notified (simulated)";
  });
}

export function markKeysPickedUp(state: AdminState, ctx: CommandContext, keyId: string, pickedUpBy: string) {
  return run(state, ctx, "keys", (d, fx) => {
    const k = keyFor(d, fx, keyId);
    if (k.status !== "ready_for_pickup") return fx.fail("Mark the keys ready first.");
    const who = text(fx, pickedUpBy, "Picked up by", 80);
    const household = sel.household(d, sel.residentContext(d, k.residentId)?.lease.id ?? "").map((r) => r.fullName.toLowerCase());
    if (!household.includes(who.toLowerCase())) return fx.fail(`${who} is not on this lease. Only household members can pick up keys.`);
    k.status = "picked_up";
    k.pickedUpBy = who;
    fx.audit("request", k.id, `Keys picked up by ${who}`, k.buildingId, "ready_for_pickup → picked_up");
    return "Marked as picked up";
  });
}

export function refundKeys(state: AdminState, ctx: CommandContext, keyId: string, reason: string) {
  const k0 = state.keys.find((x) => x.id === keyId);
  if (!k0?.paymentId) return { ok: false as const, error: "This key request has no payment." };
  const p0 = state.payments.find((p) => p.id === k0.paymentId);
  if (!p0) return { ok: false as const, error: "Payment not found." };
  if (k0.status === "picked_up") return { ok: false as const, error: "Keys were already picked up." };
  return refundPayment(state, ctx, p0.id, sel.refundable(p0), reason);
}

export function addKeyNote(state: AdminState, ctx: CommandContext, keyId: string, note: string) {
  return run(state, ctx, "keys", (d, fx) => {
    const k = keyFor(d, fx, keyId);
    k.notes.push(`${fmtShort(d.todayIso)} · ${ctx.profile.name}: ${text(fx, note, "Note", 300)}`);
    return "Note added";
  });
}

/* ================= renewals ================= */

function renewalFor(d: AdminState, fx: Fx, id: string) {
  const r = need(fx, d.renewals.find((x) => x.id === id), "Renewal");
  const l = need(fx, d.leases.find((x) => x.id === r.leaseId), "Lease");
  fx.scope(l.buildingId);
  return { r, l };
}

function applyTransition(fx: Fx, r: AdminRenewal, buildingId: string, res: TransitionResult, label: string, actor = fx.actor) {
  const from = r.offer.stage;
  r.offer = res.offer;
  r.offer.updatedAtIso = fx.stamp;
  fx.audit("renewal", r.id, label, buildingId, `${from} → ${res.offer.stage}`);
  void actor;
}

export interface OfferInput {
  options: { termMonths: 12 | 24; rentCents: number }[];
  respondByIso: string;
  signByIso: string;
}

function validateOffer(d: AdminState, fx: Fx, input: OfferInput) {
  if (!input.options.length) return fx.fail("Add at least one term.");
  const terms = new Set(input.options.map((o) => o.termMonths));
  if (terms.size !== input.options.length) return fx.fail("Each term can appear once.");
  input.options.forEach((o) => cents(fx, o.rentCents, `${o.termMonths}-month rent`));
  if (!isIsoDate(input.respondByIso) || input.respondByIso < d.todayIso) return fx.fail("Respond-by date must be today or later.");
  if (!isIsoDate(input.signByIso) || input.signByIso < input.respondByIso) return fx.fail("Sign-by date must be after the respond-by date.");
}

function nextRenewalRef(d: AdminState): string {
  const nums = d.renewals.map((r) => /^JG-REN-(\d+)$/.exec(r.id)?.[1]).filter(Boolean).map(Number);
  return `JG-REN-${Math.max(1043, ...nums) + 1}`;
}

export function createRenewalOffer(state: AdminState, ctx: CommandContext, renewalId: string, input: OfferInput) {
  return run<string>(state, ctx, "renew", (d, fx) => {
    const { r, l } = renewalFor(d, fx, renewalId);
    if (r.offer.stage !== "not_due" && r.offer.stage !== "declined") return fx.fail("An offer already exists for this lease.");
    validateOffer(d, fx, input);
    const from = r.offer.stage;
    const ref = r.hasOffer ? r.id : nextRenewalRef(d);
    const oldId = r.id;
    r.id = ref;
    r.hasOffer = true;
    r.createdIso = fx.stamp;
    r.createdBy = fx.actor;
    const o: RenewalOffer = r.offer;
    o.id = ref;
    o.ref = ref;
    o.options = input.options.sort((a, b) => a.termMonths - b.termMonths).map((x) => buildRenewalOption(o.currentEndIso, x.termMonths, x.rentCents));
    o.respondByIso = input.respondByIso;
    o.signByIso = input.signByIso;
    o.stage = "offer";
    o.acceptedTermMonths = null;
    o.selectedTermMonths = null;
    o.acceptedRentCents = null;
    o.method = null;
    o.declineReason = null;
    o.viewedAtIso = null;
    o.signing.signers.forEach((s) => (s.signed = false));
    o.updatedAtIso = fx.stamp;
    const p = d.residents.find((x) => x.id === r.residentId);
    const t = fx.template("renewal_offer", { name: p?.fullName.split(" ")[0] ?? "" });
    fx.mail(p?.email, t.subject, t.body, "Renewal");
    fx.audit("renewal", ref, from === "declined" ? "Offer re-opened" : "Offer created", l.buildingId, `${from} → offer`);
    return { message: `Offer ${ref} sent · resident notified (simulated)`, value: ref !== oldId ? ref : oldId };
  });
}

export function editRenewalOffer(state: AdminState, ctx: CommandContext, renewalId: string, input: OfferInput) {
  return run(state, ctx, "renew", (d, fx) => {
    const { r, l } = renewalFor(d, fx, renewalId);
    if (r.offer.stage !== "offer") return fx.fail("Offers can only be edited before the resident accepts.");
    validateOffer(d, fx, input);
    r.offer.options = input.options.sort((a, b) => a.termMonths - b.termMonths).map((x) => buildRenewalOption(r.offer.currentEndIso, x.termMonths, x.rentCents));
    r.offer.respondByIso = input.respondByIso;
    r.offer.signByIso = input.signByIso;
    r.offer.updatedAtIso = fx.stamp;
    fx.audit("renewal", r.id, "Offer edited", l.buildingId, input.options.map((o) => `${o.termMonths} mo ${money(o.rentCents)}`).join(" · "));
    return "Offer updated";
  });
}

export function sendRenewalReminder(state: AdminState, ctx: CommandContext, renewalId: string) {
  return run(state, ctx, "renew", (d, fx) => {
    const { r, l } = renewalFor(d, fx, renewalId);
    if (!["offer", "method", "upload", "changes", "esign_sent"].includes(r.offer.stage)) return fx.fail("Nothing to remind the resident about at this stage.");
    const p = d.residents.find((x) => x.id === r.residentId);
    fx.mail(p?.email, "Reminder: your lease renewal", `Hi ${p?.fullName.split(" ")[0] ?? ""},\n\nYour renewal (${r.id}) is waiting for you in the resident portal.`, "Renewal");
    fx.audit("renewal", r.id, "Sent reminder", l.buildingId);
    return "Reminder added to Outbox (simulated)";
  });
}

export function markEsignSent(state: AdminState, ctx: CommandContext, renewalId: string) {
  return run(state, ctx, "renew", (d, fx) => {
    const { r, l } = renewalFor(d, fx, renewalId);
    applyTransition(fx, r, l.buildingId, markEsignSentTransition(r.offer, fx.actor), "E-sign envelope sent (simulated)");
    for (const s of r.offer.signing.signers) {
      const t = fx.template("esign_sent", { name: s.name.split(" ")[0] });
      fx.mail(s.email || null, t.subject, t.body, "Renewal");
    }
    return "Envelope marked as sent (simulated — no e-sign provider)";
  });
}

export function resendEnvelope(state: AdminState, ctx: CommandContext, renewalId: string) {
  return run(state, ctx, "renew", (d, fx) => {
    const { r, l } = renewalFor(d, fx, renewalId);
    if (r.offer.stage !== "esign_sent") return fx.fail("No envelope out for signature.");
    const pending = r.offer.signing.signers.filter((s) => !s.signed);
    pending.forEach((s) => {
      s.reminderSent = true;
      fx.mail(s.email || null, "Reminder: sign your lease renewal", "Your renewal is waiting for your signature (simulated envelope).", "Renewal");
    });
    fx.audit("renewal", r.id, `Resent envelope to ${pending.map((s) => s.name).join(", ")}`, l.buildingId);
    return `Resent to ${pending.length} signer${pending.length === 1 ? "" : "s"} (simulated)`;
  });
}

export function recordSignature(state: AdminState, ctx: CommandContext, renewalId: string) {
  return run(state, ctx, "renew", (d, fx) => {
    const { r, l } = renewalFor(d, fx, renewalId);
    const next = r.offer.signing.signers.find((s) => !s.signed);
    applyTransition(fx, r, l.buildingId, recordSignerSignedTransition(r.offer, fx.actor), `Signature recorded: ${next?.name ?? ""} (simulated)`);
    return r.offer.stage === "countersign" ? "All residents signed · ready to countersign" : `${next?.name ?? "Signer"} signed (simulated)`;
  });
}

export function confirmVisit(state: AdminState, ctx: CommandContext, renewalId: string) {
  return run(state, ctx, "renew", (d, fx) => {
    const { r, l } = renewalFor(d, fx, renewalId);
    const v = r.offer.signing.visit;
    if (!v) return fx.fail("No visit requested.");
    applyTransition(fx, r, l.buildingId, confirmVisitTransition(r.offer, fx.actor), `Visit confirmed · ${fmtShort(v.dateIso)} ${v.windowLabel}`);
    fx.mail(primaryEmail(d, r.residentId), "Your signing visit is confirmed", `See you on ${fmtShort(v.dateIso)}, ${v.windowLabel}, at the management office.`, "Renewal");
    return "Visit confirmed · resident notified (simulated)";
  });
}

export function proposeVisitTime(
  state: AdminState,
  ctx: CommandContext,
  renewalId: string,
  input: { dateIso: string; windowStart: string; windowLabel: string }
) {
  return run(state, ctx, "renew", (d, fx) => {
    const { r, l } = renewalFor(d, fx, renewalId);
    const v = r.offer.signing.visit;
    if (!v) return fx.fail("No visit requested.");
    if (!isIsoDate(input.dateIso) || input.dateIso <= d.todayIso) return fx.fail("Pick a future date.");
    applyTransition(
      fx,
      r,
      l.buildingId,
      requestVisitTransition(r.offer, { ...v, dateIso: input.dateIso, windowStart: input.windowStart, windowLabel: input.windowLabel }, fx.actor),
      `Proposed new visit time · ${fmtShort(input.dateIso)} ${input.windowLabel}`
    );
    fx.mail(primaryEmail(d, r.residentId), "New time proposed for your signing visit", `We proposed ${fmtShort(input.dateIso)}, ${input.windowLabel}.`, "Renewal");
    return "New time proposed (simulated)";
  });
}

export function completeVisit(state: AdminState, ctx: CommandContext, renewalId: string) {
  return run(state, ctx, "renew", (d, fx) => {
    const { r, l } = renewalFor(d, fx, renewalId);
    applyTransition(fx, r, l.buildingId, completeVisitTransition(r.offer, fx.actor), "Visit completed · residents signed in person");
    return "Marked as signed in person";
  });
}

export function approveUpload(state: AdminState, ctx: CommandContext, renewalId: string) {
  return run(state, ctx, "renew", (d, fx) => {
    const { r, l } = renewalFor(d, fx, renewalId);
    applyTransition(fx, r, l.buildingId, approveUploadTransition(r.offer, fx.actor), "Upload approved");
    return "Upload approved · ready to countersign";
  });
}

export function requestChanges(state: AdminState, ctx: CommandContext, renewalId: string, reasons: string[], comment: string) {
  return run(state, ctx, "renew", (d, fx) => {
    const { r, l } = renewalFor(d, fx, renewalId);
    if (!reasons.length) return fx.fail("Pick at least one reason.");
    const c = comment.trim().slice(0, 500);
    applyTransition(fx, r, l.buildingId, requestChangesTransition(r.offer, reasons, c, fx.actor), `Requested changes: ${reasons.join("; ")}`);
    fx.mail(primaryEmail(d, r.residentId), "Changes needed on your signed renewal", `Please fix: ${reasons.join(", ")}.${c ? `\n\n${c}` : ""}`, "Renewal");
    return "Changes requested · resident notified (simulated)";
  });
}

export function countersign(state: AdminState, ctx: CommandContext, renewalId: string) {
  return run(state, ctx, "renew", (d, fx) => {
    const { r, l } = renewalFor(d, fx, renewalId);
    const opt = r.offer.options.find((o) => o.termMonths === r.offer.acceptedTermMonths);
    if (!opt) return fx.fail("No accepted term.");
    applyTransition(fx, r, l.buildingId, countersignTransition(r.offer, fx.actor), "Countersigned · lease renewed");
    const before = l.endIso;
    l.endIso = opt.endIso;
    if (l.status === "notice") l.status = "active";
    d.documents.unshift({
      id: fx.id("D"),
      group: "lease",
      title: "Renewed lease (signed)",
      meta: `${r.offer.unit} · ${opt.termMonths} months from ${fmtShort(opt.startIso)}, ${opt.startIso.slice(0, 4)}`,
      buildings: null,
      leaseId: l.id,
      updatedIso: d.todayIso,
      version: 1,
      flag: "",
      visible: true,
      downloads: 0,
      lead: false,
      source: "sample",
      publicHref: null,
      fileName: null,
      sizeBytes: null,
      auto: true,
    });
    fx.audit("resident", l.id, "Lease end updated by renewal", l.buildingId, `${before} → ${opt.endIso}`);
    r.offer.signing.signers.forEach((s) => fx.mail(s.email || null, "Your lease is renewed", `Your renewed lease (${r.id}) is countersigned. A copy is in your documents.`, "Renewal"));
    return `Renewed through ${fmtDate(opt.endIso)} · signed copy added to Documents`;
  });
}

export function replyRenewalQuestion(state: AdminState, ctx: CommandContext, renewalId: string, questionId: string, reply: string) {
  return run(state, ctx, "renew", (d, fx) => {
    const { r, l } = renewalFor(d, fx, renewalId);
    const q = need(fx, r.questions.find((x) => x.id === questionId), "Question");
    q.reply = { atIso: fx.stamp, by: ctx.profile.name, text: text(fx, reply, "Reply", 1000) };
    fx.mail(primaryEmail(d, r.residentId), `Re: your renewal question (${r.id})`, q.reply.text, "Renewal");
    fx.audit("renewal", r.id, "Replied to resident question", l.buildingId);
    return "Reply sent (simulated)";
  });
}

/* ---- simulated resident steps (demo only) ---- */

function residentActor(r: AdminRenewal) {
  return `resident:${r.residentId} (simulated)`;
}

export function simulateAcceptOffer(state: AdminState, ctx: CommandContext, renewalId: string, term: 12 | 24) {
  return run(state, ctx, "renew", (d, fx) => {
    const { r, l } = renewalFor(d, fx, renewalId);
    applyTransition(fx, r, l.buildingId, acceptOfferTransition(r.offer, term, residentActor(r)), `Resident accepted ${term}-month term (simulated)`);
    return `Simulated: resident accepted ${term} months`;
  });
}

export function simulateDeclineOffer(state: AdminState, ctx: CommandContext, renewalId: string, reason: string) {
  return run(state, ctx, "renew", (d, fx) => {
    const { r, l } = renewalFor(d, fx, renewalId);
    applyTransition(fx, r, l.buildingId, declineOfferTransition(r.offer, reason.trim() || null, residentActor(r)), "Resident declined renewal (simulated)");
    if (l.status === "active") l.status = "notice";
    const unit = d.units.find((u) => u.id === l.unitId);
    if (unit) unit.status = "notice";
    return "Simulated: resident declined · lease moved to notice";
  });
}

export function simulateChooseMethod(state: AdminState, ctx: CommandContext, renewalId: string, method: SigningMethod) {
  return run(state, ctx, "renew", (d, fx) => {
    const { r, l } = renewalFor(d, fx, renewalId);
    if (method === "visit") {
      if (r.offer.stage !== "method") return fx.fail("The resident must accept the offer first.");
      const p = d.residents.find((x) => x.id === r.residentId);
      applyTransition(
        fx,
        r,
        l.buildingId,
        requestVisitTransition(
          r.offer,
          { dateIso: addBusinessDays(d.todayIso, 3), windowStart: "16:00", windowLabel: "4–6 PM", phone: p?.phone ?? "", language: "English", attendeeIds: [r.residentId], notes: "" },
          residentActor(r)
        ),
        "Resident requested a signing visit (simulated)"
      );
    } else {
      applyTransition(fx, r, l.buildingId, chooseMethodTransition(r.offer, method, residentActor(r)), `Resident chose ${method === "esign" ? "e-sign" : "upload"} (simulated)`);
    }
    return "Simulated resident step applied";
  });
}

export function simulateUpload(state: AdminState, ctx: CommandContext, renewalId: string) {
  return run(state, ctx, "renew", (d, fx) => {
    const { r, l } = renewalFor(d, fx, renewalId);
    const unit = r.offer.unit.replace("Unit ", "");
    applyTransition(
      fx,
      r,
      l.buildingId,
      uploadLeaseTransition(r.offer, [{ id: fx.id("upl"), name: `renewal-lease-${unit}-signed.pdf`, mimeType: "application/pdf", sizeBytes: 1_620_000 }], residentActor(r)),
      "Resident uploaded signed lease (simulated)"
    );
    return "Simulated: signed lease uploaded";
  });
}

/* ================= documents ================= */

export interface DocumentInput {
  group: "bld" | "lease";
  title: string;
  meta: string;
  buildings: BuildingScope | null;
  leaseId: string | null;
  fileName: string;
  sizeBytes: number;
}

export function uploadDocument(state: AdminState, ctx: CommandContext, input: DocumentInput) {
  return run<string>(state, ctx, "edit", (d, fx) => {
    const title = text(fx, input.title, "Title", 90);
    if (input.group === "lease") {
      const l = need(fx, d.leases.find((x) => x.id === input.leaseId), "Lease");
      fx.scope(l.buildingId);
    } else {
      const b = input.buildings;
      if (!b || (b !== "all" && !b.length)) return fx.fail("Pick at least one building.");
      if (b === "all" && ctx.profile.buildings !== "all") return fx.fail("Your demo profile can't publish to all buildings.");
      if (b !== "all") b.forEach((id) => fx.scope(id));
    }
    const id = fx.id("D");
    const doc: AdminDocument = {
      id,
      group: input.group,
      title,
      meta: input.meta.trim().slice(0, 120),
      buildings: input.group === "bld" ? input.buildings : null,
      leaseId: input.group === "lease" ? input.leaseId : null,
      updatedIso: d.todayIso,
      version: 1,
      flag: "",
      visible: true,
      downloads: 0,
      lead: false,
      source: "upload",
      publicHref: null,
      fileName: input.fileName,
      sizeBytes: input.sizeBytes,
      auto: false,
    };
    d.documents.unshift(doc);
    fx.audit("document", id, `Uploaded “${title}”`, input.group === "lease" ? sel.lease(d, input.leaseId!)!.buildingId : "all");
    return { message: "Document added (stored in this browser session only)", value: id };
  });
}

function docFor(d: AdminState, fx: Fx, ctx: CommandContext, id: string): AdminDocument {
  const doc = need(fx, d.documents.find((x) => x.id === id), "Document");
  if (doc.leaseId) fx.scope(sel.lease(d, doc.leaseId)?.buildingId ?? "");
  else if (doc.buildings && doc.buildings !== "all") doc.buildings.forEach((b) => fx.scope(b));
  else if (ctx.profile.buildings !== "all") fx.fail("Only all-building profiles can change documents shared with every building.");
  return doc;
}

export function replaceDocument(state: AdminState, ctx: CommandContext, documentId: string, fileName: string, sizeBytes: number) {
  return run(state, ctx, "edit", (d, fx) => {
    const doc = docFor(d, fx, ctx, documentId);
    doc.version += 1;
    doc.updatedIso = d.todayIso;
    doc.source = "upload";
    doc.fileName = fileName;
    doc.sizeBytes = sizeBytes;
    doc.publicHref = null;
    fx.audit("document", doc.id, `Replaced file · v${doc.version}`, "all", `v${doc.version - 1} → v${doc.version}`);
    return `New version v${doc.version} (stored in this browser session only)`;
  });
}

export function toggleDocumentVisible(state: AdminState, ctx: CommandContext, documentId: string) {
  return run(state, ctx, "edit", (d, fx) => {
    const doc = docFor(d, fx, ctx, documentId);
    doc.visible = !doc.visible;
    fx.audit("document", doc.id, doc.visible ? "Shown to residents" : "Hidden from residents", "all");
    return doc.visible ? "Visible in the resident preview" : "Hidden from the resident preview";
  });
}

export function setDocumentFlag(state: AdminState, ctx: CommandContext, documentId: string, flag: string) {
  return run(state, ctx, "edit", (d, fx) => {
    const doc = docFor(d, fx, ctx, documentId);
    doc.flag = flag.trim().slice(0, 24);
    fx.audit("document", doc.id, doc.flag ? `Flag set: ${doc.flag}` : "Flag removed", "all");
    return "Flag updated";
  });
}

export function removeDocument(state: AdminState, ctx: CommandContext, documentId: string) {
  return run(state, ctx, "edit", (d, fx) => {
    const doc = docFor(d, fx, ctx, documentId);
    if (doc.source !== "upload" || doc.auto) return fx.fail("Only documents uploaded in this demo can be removed.");
    d.documents = d.documents.filter((x) => x.id !== doc.id);
    fx.audit("document", doc.id, `Removed “${doc.title}”`, "all");
    return "Document removed";
  });
}

/** Counter only moves from the resident preview (simulated resident download). */
export function recordDocumentDownload(state: AdminState, ctx: CommandContext, documentId: string) {
  return run(state, ctx, null, (d, fx) => {
    const doc = need(fx, d.documents.find((x) => x.id === documentId), "Document");
    doc.downloads += 1;
    return "Download counted (resident preview)";
  });
}

/* ================= announcements ================= */

export interface AnnouncementInput {
  id?: string;
  category: string;
  icon: AnnouncementIcon;
  title: string;
  description: string;
  featured: boolean;
  featuredAmount: string;
  audience: AnnouncementAudience;
  publishIso: string;
  expireIso: string | null;
  sendEmail: boolean;
}

export const ANNOUNCEMENT_TITLE_MAX = 80;
export const ANNOUNCEMENT_BODY_MAX = 280;

function audienceText(d: AdminState, a: AnnouncementAudience) {
  const names = a.buildings === "all" ? "All residents" : `All residents · ${a.buildings.map((id) => sel.building(d, id)?.name ?? id).join(", ")}`;
  return a.floors ? `${names} floors ${a.floors[0]}–${a.floors[1]}` : names;
}

export function saveAnnouncement(state: AdminState, ctx: CommandContext, input: AnnouncementInput, mode: "draft" | "publish") {
  return run<string>(state, ctx, "publish", (d, fx) => {
    const title = text(fx, input.title, "Title", ANNOUNCEMENT_TITLE_MAX);
    const description = text(fx, input.description, "Description", ANNOUNCEMENT_BODY_MAX);
    const category = text(fx, input.category, "Category", 30);
    const aud = input.audience;
    if (aud.buildings !== "all" && !aud.buildings.length) return fx.fail("Pick at least one building.");
    if (aud.buildings === "all" && ctx.profile.buildings !== "all") return fx.fail("Your demo profile can only publish to its own buildings.");
    if (aud.buildings !== "all") aud.buildings.forEach((b) => fx.scope(b));
    if (aud.floors) {
      const [a, b] = aud.floors;
      if (!Number.isInteger(a) || !Number.isInteger(b) || a < 1 || b < a || b > 60) return fx.fail("Floor range is invalid.");
    }
    if (!isIsoDate(input.publishIso)) return fx.fail("Publish date is required.");
    if (input.expireIso && input.expireIso < input.publishIso) return fx.fail("Expiry must be after the publish date.");
    if (input.featured && !input.featuredAmount.trim()) return fx.fail("A featured announcement needs a highlight (e.g. $50).");
    const existing = input.id ? d.announcements.find((x) => x.id === input.id) : undefined;
    if (input.id && !existing) return fx.fail("Announcement not found.");
    if (existing && existing.status === "archived") return fx.fail("Archived announcements can't be edited.");
    const status: AdminAnnouncement["status"] = mode === "draft" ? "draft" : input.publishIso > d.todayIso ? "scheduled" : "published";
    const id = existing?.id ?? fx.id("AN");
    const wasPublished = existing?.status === "published";
    const next: AdminAnnouncement = {
      id,
      category,
      icon: input.icon,
      title,
      description,
      dateLabel: input.featured ? "Pinned" : fmtShort(input.publishIso),
      featured: input.featured,
      featuredAmount: input.featured ? input.featuredAmount.trim().slice(0, 8) : "",
      audience: { buildings: aud.buildings, floors: aud.floors },
      status,
      publishIso: status === "published" && input.publishIso > d.todayIso ? d.todayIso : input.publishIso,
      expireIso: input.expireIso,
      sendEmail: input.sendEmail,
      readPct: existing?.readPct ?? 0,
    };
    if (next.featured) {
      d.announcements.forEach((a) => {
        if (a.id !== id && a.featured) {
          a.featured = false;
          a.dateLabel = fmtShort(a.publishIso);
          fx.audit("announcement", a.id, "Unpinned (another announcement was featured)", "all");
        }
      });
    }
    if (existing) Object.assign(existing, next);
    else d.announcements.unshift(next);
    if (status === "published" && !wasPublished && next.sendEmail) {
      fx.mail(audienceText(d, next.audience), title, description, "Announcement");
    }
    fx.audit("announcement", id, `${existing ? "Edited" : "Created"} “${title}”`, aud.buildings === "all" ? "all" : aud.buildings[0], `${existing?.status ?? "—"} → ${status}`);
    const msg =
      status === "draft" ? "Draft saved" : status === "scheduled" ? `Scheduled for ${fmtShort(next.publishIso)}` : "Published in the panel (the real resident portal is not connected)";
    return { message: msg, value: id };
  });
}

export function publishAnnouncementNow(state: AdminState, ctx: CommandContext, id: string) {
  return run(state, ctx, "publish", (d, fx) => {
    const a = need(fx, d.announcements.find((x) => x.id === id), "Announcement");
    if (a.audience.buildings !== "all") a.audience.buildings.forEach((b) => fx.scope(b));
    else if (ctx.profile.buildings !== "all") fx.fail("Your demo profile can only publish to its own buildings.");
    if (a.status !== "draft" && a.status !== "scheduled") return fx.fail("Only drafts or scheduled announcements can be published now.");
    const before = a.status;
    a.status = "published";
    a.publishIso = d.todayIso;
    if (!a.featured) a.dateLabel = fmtShort(d.todayIso);
    if (a.sendEmail) fx.mail(audienceText(d, a.audience), a.title, a.description, "Announcement");
    fx.audit("announcement", a.id, `Published “${a.title}”`, a.audience.buildings === "all" ? "all" : a.audience.buildings[0], `${before} → published`);
    return "Published in the panel (the real resident portal is not connected)";
  });
}

export function archiveAnnouncement(state: AdminState, ctx: CommandContext, id: string) {
  return run(state, ctx, "publish", (d, fx) => {
    const a = need(fx, d.announcements.find((x) => x.id === id), "Announcement");
    if (a.audience.buildings !== "all") a.audience.buildings.forEach((b) => fx.scope(b));
    else if (ctx.profile.buildings !== "all") fx.fail("Your demo profile can only archive announcements of its own buildings.");
    if (a.status === "archived") return fx.fail("Already archived.");
    const before = a.status;
    a.status = "archived";
    a.featured = false;
    fx.audit("announcement", a.id, `Archived “${a.title}”`, "all", `${before} → archived`);
    return "Archived";
  });
}

/* ================= feedback ================= */

export function setFeedbackStatus(state: AdminState, ctx: CommandContext, id: string, status: FeedbackStatus) {
  return run(state, ctx, "edit", (d, fx) => {
    const f = need(fx, d.feedback.find((x) => x.id === id), "Feedback");
    fx.scope(f.buildingId);
    if (f.status === status) return "No changes";
    fx.audit("feedback", f.id, "Status changed", f.buildingId, `${f.status} → ${status}`);
    f.status = status;
    return "Status updated";
  });
}

export function replyFeedback(state: AdminState, ctx: CommandContext, id: string, reply: string) {
  return run(state, ctx, "edit", (d, fx) => {
    const f = need(fx, d.feedback.find((x) => x.id === id), "Feedback");
    fx.scope(f.buildingId);
    if (f.sender.kind === "anonymous") return fx.fail("Anonymous feedback can't be answered: there is no sender on record.");
    const t = text(fx, reply, "Reply", 1000);
    f.replies.push({ atIso: fx.stamp, by: ctx.profile.name, text: t });
    if (f.status === "new") f.status = "in_review";
    fx.mail(primaryEmail(d, f.sender.residentId), `Re: your feedback about ${f.topic.toLowerCase()}`, t, "Feedback");
    fx.audit("feedback", f.id, "Replied to resident", f.buildingId);
    return "Reply added to Outbox (simulated)";
  });
}

/* ================= spaces ================= */

function spaceFor(d: AdminState, fx: Fx, id: string) {
  const s = need(fx, d.spaces.find((x) => x.id === id), "Space");
  fx.scope(s.buildingId);
  return s;
}

export function toggleSpace(state: AdminState, ctx: CommandContext, spaceId: string) {
  return run(state, ctx, "system", (d, fx) => {
    const s = spaceFor(d, fx, spaceId);
    s.active = !s.active;
    fx.audit("space", s.id, s.active ? "Space enabled" : "Space disabled", s.buildingId);
    return s.active ? `${s.name} enabled` : `${s.name} disabled · new requests blocked`;
  });
}

export type PricingInput = Omit<SpacePricingVersion, "version">;

export function addPricingVersion(state: AdminState, ctx: CommandContext, spaceId: string, input: PricingInput) {
  return run(state, ctx, "system", (d, fx) => {
    const s = spaceFor(d, fx, spaceId);
    if (!isIsoDate(input.effectiveIso) || input.effectiveIso < d.todayIso) return fx.fail("Effective date must be today or later.");
    if (s.pricing.some((p) => p.effectiveIso === input.effectiveIso)) return fx.fail("A version already starts that day.");
    cents(fx, input.hourlyRateCents, "Hourly rate");
    cents(fx, input.cleaningFeeCents, "Cleaning fee", true);
    cents(fx, input.lateCancellationFeeCents, "Late-cancellation fee", true);
    cents(fx, input.overtimeCents, "Overtime fee", true);
    for (const [v, label] of [[input.minHours, "Minimum hours"], [input.maxGuests, "Max guests"], [input.freeCancellationDays, "Free-cancellation days"]] as const) {
      if (!Number.isInteger(v) || v < 0) return fx.fail(`${label} must be a whole number.`);
    }
    const version = Math.max(0, ...s.pricing.map((p) => p.version)) + 1;
    s.pricing.push({ ...input, version });
    s.pricing.sort((a, b) => a.effectiveIso.localeCompare(b.effectiveIso));
    fx.audit("space", s.id, `Pricing v${version} from ${fmtShort(input.effectiveIso)} · ${money(input.hourlyRateCents)}/hr`, s.buildingId);
    return `Pricing v${version} saved · existing bookings keep their quote`;
  });
}

export function addAgreementVersion(state: AdminState, ctx: CommandContext, spaceId: string, fileName: string) {
  return run(state, ctx, "system", (d, fx) => {
    const s = spaceFor(d, fx, spaceId);
    if (s.agreements.some((a) => a.status === "draft")) return fx.fail("Publish or discard the current draft first.");
    const version = `v${s.agreements.length + 1}`;
    s.agreements.push({ version, status: "draft", createdIso: d.todayIso, fileName });
    fx.audit("space", s.id, `Agreement ${version} draft added`, s.buildingId);
    return `Agreement ${version} saved as draft`;
  });
}

export function publishAgreement(state: AdminState, ctx: CommandContext, spaceId: string, version: string) {
  return run(state, ctx, "system", (d, fx) => {
    const s = spaceFor(d, fx, spaceId);
    const a = need(fx, s.agreements.find((x) => x.version === version && x.status === "draft"), "Draft agreement");
    a.status = "published";
    fx.audit("space", s.id, `Agreement ${version} published`, s.buildingId, "draft → published");
    return `Agreement ${version} published · new bookings must accept it`;
  });
}

export function blockDate(state: AdminState, ctx: CommandContext, spaceId: string, dateIso: string, reason: string) {
  return run(state, ctx, "system", (d, fx) => {
    const s = spaceFor(d, fx, spaceId);
    if (!isIsoDate(dateIso) || dateIso < d.todayIso) return fx.fail("Pick today or a future date.");
    if (s.blocked.some((b) => b.dateIso === dateIso)) return fx.fail("That date is already blocked.");
    const why = text(fx, reason, "Reason", 100);
    s.blocked.push({ dateIso, reason: why });
    s.blocked.sort((a, b) => a.dateIso.localeCompare(b.dateIso));
    const affected = d.bookings.filter((b) => b.spaceId === s.id && b.dateIso === dateIso && ["requested", "pending_approval", "approved"].includes(b.status));
    fx.audit("space", s.id, `Blocked ${fmtShort(dateIso)}: ${why}`, s.buildingId);
    return affected.length ? `Blocked · ${affected.length} booking${affected.length === 1 ? "" : "s"} on that day need review` : "Date blocked";
  });
}

export function unblockDate(state: AdminState, ctx: CommandContext, spaceId: string, dateIso: string) {
  return run(state, ctx, "system", (d, fx) => {
    const s = spaceFor(d, fx, spaceId);
    s.blocked = s.blocked.filter((b) => b.dateIso !== dateIso);
    fx.audit("space", s.id, `Unblocked ${fmtShort(dateIso)}`, s.buildingId);
    return "Date unblocked";
  });
}

/* ================= outbox ================= */

export function resendMessage(state: AdminState, ctx: CommandContext, messageId: string) {
  return run(state, ctx, "edit", (d, fx) => {
    const m = need(fx, d.outbox.find((x) => x.id === messageId), "Message");
    if (m.status === "sent") return fx.fail("Already sent (simulated).");
    if (!m.to.includes("@") && !m.to.startsWith("All residents")) return fx.fail("No valid recipient.");
    m.attempts += 1;
    m.status = "sent";
    fx.audit("settings", m.id, `Resent “${m.subject}” (simulated)`, "all", "failed → sent");
    return "Marked as sent (simulated — nothing was delivered)";
  });
}

/* ================= settings ================= */

export function savePolicies(state: AdminState, ctx: CommandContext, patch: Policies) {
  return run(state, ctx, "system", (d, fx) => {
    const p = patch;
    for (const [k, v] of Object.entries(p)) {
      if (!Number.isInteger(v) || v < 0) return fx.fail(`${k} must be a whole, non-negative number.`);
    }
    if (p.bookingApprovalDays < 1 || p.bookingApprovalDays > 7) return fx.fail("Approval window must be 1–7 days (card holds expire).");
    if (p.maxKeysPerRequest < 1 || p.maxKeysPerRequest > 10) return fx.fail("Max keys per request must be 1–10.");
    if (p.keySlaBusinessDays < 1) return fx.fail("Key SLA must be at least 1 business day.");
    const changed = (Object.keys(p) as (keyof Policies)[]).filter((k) => d.policies[k] !== p[k]);
    if (!changed.length) return "No changes";
    fx.audit("settings", "policies", `Policies updated: ${changed.join(", ")}`, "all", changed.map((k) => `${k} ${d.policies[k]} → ${p[k]}`).join("; "));
    d.policies = { ...p };
    return "Policies saved (demo values)";
  });
}

export function inviteStaffUser(
  state: AdminState,
  ctx: CommandContext,
  input: { name: string; email: string; role: StaffRole; buildings: BuildingScope }
) {
  return run(state, ctx, "system", (d, fx) => {
    const name = text(fx, input.name, "Name", 60);
    const email = input.email.trim().toLowerCase();
    if (!isStaffEmail(email)) return fx.fail("Staff e-mails must end in @jaygroupny.com.");
    if (d.staff.some((s) => s.email === email)) return fx.fail("That staff member already exists.");
    if (input.buildings !== "all" && !input.buildings.length) return fx.fail("Pick at least one building.");
    const id = fx.id("SU");
    d.staff.push({ id, name, email, role: input.role, buildings: input.buildings, active: true, invitedIso: d.todayIso });
    fx.mail(email, "You were added to the Jay Group staff panel (demo)", "This is a simulated invite. No account was created.", "Invite");
    fx.audit("settings", id, `Added staff ${name} (${input.role}) — demo only, no real account`, "all");
    return "Staff entry added (demo list only — no account or access was created)";
  });
}

export function toggleStaffUser(state: AdminState, ctx: CommandContext, staffId: string) {
  return run(state, ctx, "system", (d, fx) => {
    const s = need(fx, d.staff.find((x) => x.id === staffId), "Staff member");
    if (s.email === ctx.profile.email) return fx.fail("You can't deactivate your own demo profile.");
    s.active = !s.active;
    fx.audit("settings", s.id, `${s.active ? "Reactivated" : "Deactivated"} ${s.name} (demo list)`, "all");
    return s.active ? "Reactivated (demo list)" : "Deactivated (demo list)";
  });
}

export function saveTemplate(state: AdminState, ctx: CommandContext, templateId: string, subject: string, body: string) {
  return run(state, ctx, "system", (d, fx) => {
    const t = need(fx, d.templates.find((x) => x.id === templateId), "Template");
    t.subject = text(fx, subject, "Subject", 120);
    t.body = text(fx, body, "Body", 4000);
    fx.audit("settings", t.id, `Edited template “${t.name}”`, "all");
    return "Template saved";
  });
}

/* ================= demo tools ================= */

/** Moves the demo clock forward: charges rent on new months (autopay pays on the 1st) and publishes due announcements. */
export function setDemoDate(state: AdminState, ctx: CommandContext, dateIso: string) {
  return run(state, ctx, "demo", (d, fx) => {
    if (!isIsoDate(dateIso)) return fx.fail("Invalid date.");
    if (dateIso <= d.todayIso) return fx.fail("The demo clock only moves forward. Use Reset to go back.");
    if (daysBetween(d.todayIso, dateIso) > 400) return fx.fail("Move at most ~13 months at a time.");
    const from = d.todayIso;
    const startPeriod = addMonths(periodOf(from), 1);
    let charged = 0;
    for (let p = startPeriod; p <= periodOf(dateIso); p = addMonths(p, 1)) {
      for (const l of d.leases) {
        if (l.status === "former" || periodOf(l.startIso) > p || periodOf(l.endIso) < p) continue;
        const id = `RC-${p}-${l.id}`;
        if (d.rent.some((c) => c.leaseId === l.id && c.period === p)) continue;
        d.rent.push({
          id,
          leaseId: l.id,
          period: p,
          rentCents: l.rentCents,
          lateFeeCents: 0,
          waivedReason: null,
          payments: l.autopay ? [{ id: fx.id("RP"), amountCents: l.rentCents, dateIso: `${p}-01`, method: "Autopay ACH" }] : [],
        });
        charged += 1;
      }
      fx.audit("rent", p, `${fmtPeriod(p)} rent charged (simulated)`, "all");
    }
    d.todayIso = dateIso;
    for (const a of d.announcements) {
      if (a.status === "scheduled" && a.publishIso <= dateIso) {
        a.status = "published";
        if (a.sendEmail) fx.mail(audienceText(d, a.audience), a.title, a.description, "Announcement");
        fx.audit("announcement", a.id, `Scheduled publish “${a.title}”`, "all", "scheduled → published");
      }
    }
    fx.audit("demo", "clock", `Demo clock moved to ${fmtShort(dateIso)}`, "all", `${from} → ${dateIso}`);
    return `Demo date is now ${fmtDate(dateIso)}${charged ? ` · ${charged} rent charges created` : ""}`;
  });
}

export function advanceDemoClock(state: AdminState, ctx: CommandContext, days: number) {
  return setDemoDate(state, ctx, addDays(state.todayIso, days));
}

/** Creates five coherent requests at The Fleet Brooklyn so the queues have fresh work. */
export function generateDemoRequests(state: AdminState, ctx: CommandContext) {
  return run(state, ctx, "demo", (d, fx) => {
    const fleet = d.residents.filter((r) => r.isPrimary && d.leases.some((l) => l.id === r.leaseId && l.buildingId === "the-fleet" && l.status !== "former"));
    if (fleet.length < 2) return fx.fail("Not enough Fleet residents.");
    const pick = (i: number) => fleet[(d.seq + i) % fleet.length];
    const lounge = d.spaces.find((s) => s.id === "resident-lounge");
    const price = lounge ? sel.currentPricing(d, lounge) : null;
    const created: string[] = [];

    // 1. Lounge booking with a card hold.
    if (lounge && price) {
      const r = pick(0);
      const hours = Math.max(price.minHours, 3);
      let day = addDays(d.todayIso, 9);
      while (lounge.blocked.some((b) => b.dateIso === day) || d.bookings.some((b) => b.spaceId === lounge.id && b.dateIso === day && b.status === "approved")) day = addDays(day, 1);
      const bkId = fx.id("BK");
      const payId = fx.id("PAY");
      const total = price.hourlyRateCents * hours + price.cleaningFeeCents;
      const deadline = `${addDays(d.todayIso, d.policies.bookingApprovalDays)}T09:00`;
      d.bookings.unshift({
        id: bkId,
        residentId: r.id,
        buildingId: "the-fleet",
        spaceId: lounge.id,
        dateIso: day,
        startHour: 18,
        durationHours: hours,
        guests: "11–20 guests",
        status: "pending_approval",
        quote: { pricingVersion: price.version, hourlyRateCents: price.hourlyRateCents, hours, rentalCents: price.hourlyRateCents * hours, cleaningCents: price.cleaningFeeCents, totalCents: total, lateCancellationFeeCents: price.lateCancellationFeeCents, freeCancellationDays: price.freeCancellationDays },
        agreement: { version: sel.currentAgreement(lounge)?.version ?? "v1", acceptedIso: d.todayIso },
        paymentId: payId,
        approvalDeadline: deadline,
        declineReason: null,
        createdIso: fx.stamp,
        checklist: {},
        notes: [],
      });
      d.payments.unshift({
        id: payId,
        purpose: "space_booking",
        requestId: bkId,
        residentId: r.id,
        buildingId: "the-fleet",
        amountCents: total,
        refundedCents: 0,
        status: "authorized",
        cardLabel: "Visa •••• 4242",
        createdIso: d.todayIso,
        approvalDeadline: deadline,
        needsReview: false,
        lineItems: [
          { label: `${lounge.name} (${hours} hr)`, amountCents: price.hourlyRateCents * hours },
          { label: "Cleaning fee", amountCents: price.cleaningFeeCents },
        ],
        events: [
          { atIso: fx.stamp, label: "Checkout created (simulated)", ref: `evt_demo_${payId}_1` },
          { atIso: fx.stamp, label: "Authorized · hold placed", ref: `evt_demo_${payId}_2` },
        ],
      });
      fx.audit("request", bkId, `Requested ${lounge.name} · ${fmtShort(day)} (hold ${money(total)})`, "the-fleet");
      created.push(bkId);
    }

    // 2. Free rooftop request.
    {
      const r = pick(1);
      const id = fx.id("BK");
      d.bookings.unshift({ id, residentId: r.id, buildingId: "the-fleet", spaceId: "rooftop-terrace", dateIso: addDays(d.todayIso, 3), startHour: 15, durationHours: 2, guests: "1–10 guests", status: "requested", quote: null, agreement: null, paymentId: null, approvalDeadline: null, declineReason: null, createdIso: fx.stamp, checklist: {}, notes: [] });
      fx.audit("request", id, "Requested Rooftop terrace", "the-fleet");
      created.push(id);
    }

    // 3. Paid key request.
    {
      const r = pick(2);
      const id = fx.id("KR");
      const payId = fx.id("PAY");
      const qty = 1;
      const total = d.policies.keyPriceCents * qty;
      d.keys.unshift({ id, residentId: r.id, buildingId: "the-fleet", keyType: "Mailbox key", quantity: qty, unitPriceCents: d.policies.keyPriceCents, totalCents: total, status: "paid_pending_pickup", requestedIso: d.todayIso, paidIso: d.todayIso, paymentId: payId, pickedUpBy: null, notes: [] });
      d.payments.unshift({ id: payId, purpose: "extra_key", requestId: id, residentId: r.id, buildingId: "the-fleet", amountCents: total, refundedCents: 0, status: "paid", cardLabel: "Visa •••• 4242", createdIso: d.todayIso, approvalDeadline: null, needsReview: false, lineItems: [{ label: `Extra key — Mailbox key × ${qty}`, amountCents: total }], events: [{ atIso: fx.stamp, label: "Paid (simulated)", ref: `evt_demo_${payId}_1` }] });
      fx.audit("request", id, `Paid for ${qty} × mailbox key`, "the-fleet", "pending_payment → paid_pending_pickup");
      created.push(id);
    }

    // 4. Resident feedback, 5. anonymous feedback (no identity stored).
    {
      const r = pick(3);
      const id = fx.id("FB");
      d.feedback.unshift({ id, buildingId: "the-fleet", rating: 4, topic: "Building team", message: "Thanks for the quick help with my package this week.", createdIso: d.todayIso, status: "new", sender: { kind: "resident", residentId: r.id }, replies: [] });
      const anonId = fx.id("FB");
      d.feedback.unshift({ id: anonId, buildingId: "the-fleet", rating: 2, topic: "Cleanliness", message: "Trash room on the 6th floor needs attention in the evenings.", createdIso: d.todayIso, status: "new", sender: { kind: "anonymous" }, replies: [] });
      created.push(id, anonId);
    }
    fx.audit("demo", "generate", `Generated ${created.length} demo requests`, "the-fleet", created.join(", "));
    return `${created.length} demo requests created at The Fleet Brooklyn`;
  });
}

export function simulateDispute(state: AdminState, ctx: CommandContext) {
  return run(state, ctx, "demo", (d, fx) => {
    const p = d.payments.find((x) => (x.status === "captured" || x.status === "paid") && !x.needsReview);
    if (!p) return fx.fail("No captured or paid payment available.");
    p.needsReview = true;
    payEvent(d, p, "charge.dispute.created (simulated)", fx.stamp);
    fx.audit("payment", p.id, "Dispute opened (simulated)", p.buildingId);
    return `Simulated dispute on ${p.id}`;
  });
}
