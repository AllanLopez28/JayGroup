// Cancellation refund rule (pure; also used by the portal for the preview text).

import { daysBetweenIso } from "@/lib/clock";

const nyIsoFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export interface CancellationRefundResult {
  refundCents: number;
  retainedFeeCents: number;
  isFullRefund: boolean;
  daysBeforeEvent: number;
  freeCancellationDays: number;
  lateCancellationFeeCents: number;
}

/**
 * Refund on cancellation. Uses the cancellation terms copied into the booking when it was
 * requested (later price changes never apply to existing bookings).
 */
export function refundForCancellation(
  booking: {
    eventDateIso: string;
    totalCents: number;
    freeCancellationDays: number;
    lateCancellationFeeCents: number;
  },
  cancelledAt: Date | string
): CancellationRefundResult {
  if (!Number.isInteger(booking.totalCents) || booking.totalCents < 0) {
    throw new Error("Invalid booking totalCents.");
  }

  const { freeCancellationDays, lateCancellationFeeCents } = booking;
  const cancelledIso =
    typeof cancelledAt === "string" && /^\d{4}-\d{2}-\d{2}$/.test(cancelledAt)
      ? cancelledAt
      : nyIsoFormatter.format(
          typeof cancelledAt === "string" ? new Date(cancelledAt) : cancelledAt
        );

  const daysBeforeEvent = daysBetweenIso(cancelledIso, booking.eventDateIso);

  if (daysBeforeEvent >= freeCancellationDays) {
    return {
      refundCents: booking.totalCents,
      retainedFeeCents: 0,
      isFullRefund: true,
      daysBeforeEvent,
      freeCancellationDays,
      lateCancellationFeeCents,
    };
  }

  const retainedFeeCents = Math.min(
    booking.totalCents,
    lateCancellationFeeCents
  );
  const refundCents = Math.max(0, booking.totalCents - retainedFeeCents);

  return {
    refundCents,
    retainedFeeCents,
    isFullRefund: refundCents === booking.totalCents,
    daysBeforeEvent,
    freeCancellationDays,
    lateCancellationFeeCents,
  };
}
