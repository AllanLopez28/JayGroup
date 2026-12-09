// Resident-facing wording of a request, derived from its stored state (the database keeps
// statuses, never display strings, so the portal and the staff panel always agree).

import { formatDateNY, formatHour24, formatMoneyCents } from "@/lib/clock";
import { bookingStatusLabel } from "@/lib/payments/status-labels";
import type { BookingLifecycleStatus, KeyLifecycleStatus } from "@/lib/portal/repository";

const KEY_LABEL: Record<string, string> = { apartment: "Apartment key", mailbox: "Mailbox key", fob: "Building fob" };

export function describeKey(k: {
  keyTypeId: string;
  quantity: number;
  status: KeyLifecycleStatus;
  totalCents: number;
  createdDateIso: string;
  paidDateIso?: string | null;
  pickedUpBy?: string | null;
  refundedCents?: number;
  cardLast4?: string | null;
  slaBusinessDays: number;
}): { title: string; meta: string; status: string } {
  const title = `${k.quantity} × ${KEY_LABEL[k.keyTypeId] ?? "Key"}`;
  const amount = formatMoneyCents(k.totalCents, true);
  const card = k.cardLast4 ? ` (•••• ${k.cardLast4})` : "";
  switch (k.status) {
    case "paid_pending_pickup":
      return { title, status: "Paid", meta: `Paid by card${card} · ${amount} · ready in ${k.slaBusinessDays} business days` };
    case "ready_for_pickup":
      return { title, status: "Ready for pickup", meta: `Paid by card${card} · ${amount} · ready at the front desk` };
    case "picked_up": {
      const by = k.pickedUpBy ? `Picked up by ${k.pickedUpBy} · ` : "";
      return { title, status: "Picked up", meta: `${by}Paid ${formatDateNY(k.paidDateIso ?? k.createdDateIso)} · ${amount}` };
    }
    case "refunded":
      return { title, status: "Refunded", meta: `Refunded ${formatMoneyCents(k.refundedCents || k.totalCents, true)} to card` };
    default:
      return { title, status: "Payment pending", meta: `Sent ${formatDateNY(k.createdDateIso)} · ${amount} payment pending` };
  }
}

export function describeBooking(b: {
  spaceName: string;
  eventDateIso: string;
  startHour: number;
  durationHours: number;
  guests: string;
  status: BookingLifecycleStatus;
  totalCents: number | null;
  refundedCents?: number;
  createdDateIso: string;
}): { title: string; meta: string; status: string } {
  const shortDate = formatDateNY(b.eventDateIso, { weekday: "short", month: "short", day: "numeric" });
  const title = `${b.spaceName} · ${shortDate} · ${formatHour24(b.startHour)}–${formatHour24(b.startHour + b.durationHours)}`;
  const meta =
    b.totalCents !== null
      ? `Requested ${formatDateNY(b.createdDateIso)} · ${b.guests} · ${formatMoneyCents(b.totalCents)}`
      : `Requested ${formatDateNY(b.createdDateIso)} · ${b.guests}`;
  const status = b.totalCents === null && b.status === "requested" ? "Requested" : bookingStatusLabel(b.status, b.totalCents ?? undefined, b.refundedCents);
  return { title, meta, status };
}
