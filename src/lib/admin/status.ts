// Status dictionary for the staff panel: one place for staff labels, the matching
// resident-facing preview label, the pill tone and whether staff must act.

export type Tone = "ok" | "warn" | "err" | "info" | "neutral" | "brass";

export interface StatusDef {
  /** Resident-facing label (preview only; the real portal keeps its own copy for now). */
  r?: string;
  /** Staff label. */
  a: string;
  t: Tone;
  /** Requires staff action. */
  s?: boolean;
}

export const STATUS = {
  booking: {
    requested: { r: "Requested", a: "New request", t: "info", s: true },
    pending_payment: { r: "Payment pending", a: "Awaiting card", t: "neutral" },
    pending_approval: { r: "Card hold placed — awaiting approval", a: "Hold placed · approve by {d}", t: "warn", s: true },
    approved: { r: "Approved{chg}", a: "Approved{cap}", t: "ok" },
    declined: { r: "Declined{rel}", a: "Declined{rel2}", t: "err" },
    cancelled: { r: "Cancelled", a: "Cancelled", t: "neutral" },
    payment_not_completed: { r: "Payment not completed", a: "Checkout abandoned", t: "neutral" },
  },
  key: {
    pending_payment: { r: "Payment pending", a: "Awaiting payment", t: "neutral" },
    paid_pending_pickup: { r: "Paid", a: "To prepare", t: "warn", s: true },
    ready_for_pickup: { r: "Ready for pickup", a: "Ready · waiting resident", t: "info" },
    picked_up: { r: "Picked up", a: "Delivered", t: "ok" },
    payment_not_completed: { r: "Payment not completed", a: "Checkout abandoned", t: "neutral" },
    refunded: { r: "Refunded", a: "Refunded", t: "neutral" },
  },
  payment: {
    pending_payment: { a: "Pending payment", t: "neutral" },
    paid: { a: "Paid", t: "ok" },
    authorized: { a: "Authorized (hold)", t: "warn" },
    captured: { a: "Captured", t: "ok" },
    released: { a: "Released", t: "neutral" },
    expired: { a: "Expired", t: "neutral" },
    failed: { a: "Failed", t: "err" },
    refunded: { a: "Refunded", t: "neutral" },
    partially_refunded: { a: "Partially refunded", t: "info" },
  },
  renewal: {
    not_due: { r: "Renewal offer expected {est}", a: "Not offered yet", t: "neutral", s: true },
    offer: { r: "Your renewal offer is ready", a: "Offer sent · waiting resident", t: "info" },
    method: { r: "Choose how to sign", a: "Accepted · choosing method", t: "info" },
    esign_requested: { r: "E-sign requested", a: "Send e-sign envelope", t: "warn", s: true },
    esign_sent: { r: "Sign via email", a: "Waiting signatures ({x})", t: "info" },
    visit_requested: { r: "Visit requested", a: "Confirm visit", t: "warn", s: true },
    visit_scheduled: { r: "Visit confirmed", a: "Visit on {d} · mark signed", t: "warn", s: true },
    upload: { r: "Download, sign & upload", a: "Waiting upload", t: "info" },
    upload_review: { r: "Upload under review", a: "Review upload", t: "warn", s: true },
    changes: { r: "Changes requested", a: "Changes requested · waiting resident", t: "info" },
    countersign: { r: "Awaiting final signature", a: "Countersign", t: "warn", s: true },
    completed: { r: "Renewed", a: "Renewed", t: "ok" },
    declined: { r: "Not renewing", a: "Not renewing · plan move-out", t: "err", s: true },
  },
  rent: {
    due: { a: "Due", t: "info" },
    paid: { a: "Paid", t: "ok" },
    partial: { a: "Partial", t: "warn" },
    overdue: { a: "Overdue", t: "err" },
    late_fee_applied: { a: "Late fee applied", t: "err" },
    waived: { a: "Fee waived", t: "neutral" },
  },
  feedback: {
    new: { a: "New", r: "Received", t: "warn" },
    in_review: { a: "In review", r: "Received", t: "info" },
    resolved: { a: "Resolved", r: "Resolved", t: "ok" },
    archived: { a: "Archived", r: "Resolved", t: "neutral" },
  },
  ann: {
    draft: { a: "Draft", t: "neutral" },
    scheduled: { a: "Scheduled", t: "info" },
    published: { a: "Published", t: "ok" },
    expired: { a: "Expired", t: "neutral" },
    archived: { a: "Archived", t: "neutral" },
  },
  outbox: {
    queued: { a: "queued", t: "info" },
    not_sent: { a: "not sent · e-mail off", t: "neutral" },
    failed: { a: "failed", t: "err" },
  },
} as const satisfies Record<string, Record<string, StatusDef>>;

export type StatusKind = keyof typeof STATUS;

export type StatusVars = Record<string, string | number | undefined>;

export function fill(template: string, vars?: StatusVars): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) =>
    vars && vars[k] != null ? String(vars[k]) : ""
  );
}

export function statusDef(kind: StatusKind, status: string): StatusDef {
  const table = STATUS[kind] as Record<string, StatusDef>;
  return table[status] ?? { a: status, t: "neutral" };
}

export function staffLabel(kind: StatusKind, status: string, vars?: StatusVars): string {
  return fill(statusDef(kind, status).a, vars);
}

export function residentLabel(kind: StatusKind, status: string, vars?: StatusVars): string {
  const d = statusDef(kind, status);
  return d.r ? fill(d.r, vars) : "—";
}

export function needsStaff(kind: StatusKind, status: string): boolean {
  return !!statusDef(kind, status).s;
}
