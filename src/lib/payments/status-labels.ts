// Resident-facing booking status wording (shared by fulfillment and the portal views).

import { formatMoneyCents } from "@/lib/clock";
import type { RequestLifecycleStatus } from "@/lib/portal/repository";

export function bookingStatusLabel(
  lifecycle: RequestLifecycleStatus,
  totalCents?: number,
  refundedCents?: number
): string {
  switch (lifecycle) {
    case "pending_approval":
      return "Card hold placed — awaiting approval";
    case "approved":
      return totalCents !== undefined
        ? `Approved — charged ${formatMoneyCents(totalCents)}`
        : "Approved";
    case "declined":
      return "Declined — hold released";
    case "cancelled":
      if (refundedCents && refundedCents > 0) {
        return `Cancelled — refunded ${formatMoneyCents(refundedCents)}`;
      }
      return "Cancelled";
    case "payment_not_completed":
      return "Payment not completed";
    case "pending_payment":
      return "Payment pending";
    default:
      return "Requested";
  }
}
