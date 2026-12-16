import { guideBookingStarted } from "@/lib/portal/guide-bookings";
import { formatMoneyCents } from "@/lib/clock";
import {
  bookingStatusLabel,
  type FulfillmentDeps,
} from "@/lib/payments/fulfillment";
import { getPaymentGateway } from "@/lib/payments/gateway";
import { refundForCancellation } from "@/lib/payments/pricing";
import { getPaymentRepository } from "@/lib/payments/repository";
import type { PaymentRecord } from "@/lib/payments/types";
import { getPortalRepository } from "@/lib/portal/repository";
import type { PortalRequestRecord } from "@/lib/portal/repository";

export interface StaffActionResult {
  payment: PaymentRecord;
  request: PortalRequestRecord | null;
}

export async function approveBooking(
  bookingId: string,
  actor = "staff:demo",
  deps?: FulfillmentDeps
): Promise<StaffActionResult> {
  const gateway = deps?.gateway ?? getPaymentGateway();
  const paymentRepo = deps?.paymentRepo ?? getPaymentRepository();
  const portalRepo = deps?.portalRepo ?? getPortalRepository();

  const payment = await paymentRepo.getByRequestId(bookingId);
  if (!payment || payment.purpose !== "space_booking") {
    throw new Error("Space booking payment not found.");
  }
  if (payment.status !== "authorized" || !payment.paymentIntentId) {
    throw new Error(
      `Booking cannot be approved while payment is in status "${payment.status}".`
    );
  }

  await gateway.capture(payment.paymentIntentId, `capture:${payment.id}`);

  const nowIso = new Date().toISOString();
  const updatedPayment = await paymentRepo.update(
    payment.id,
    payment.version,
    (cur) => ({
      ...cur,
      status: "captured",
      events: [
        ...cur.events,
        {
          at: nowIso,
          type: "booking.approved_and_captured",
          data: {
            paymentIntentId: cur.paymentIntentId,
            amountCents: cur.amountCents,
            actor,
          },
        },
      ],
    })
  );

  const updatedRequest = await portalRepo.updateRequest(bookingId, (cur) => ({
    ...cur,
    lifecycleStatus: "approved",
    status: bookingStatusLabel("approved", updatedPayment.amountCents),
    audit: [
      ...(cur.audit ?? []),
      {
        at: nowIso,
        type: "booking.approved",
        actor,
        note: `Captured ${formatMoneyCents(updatedPayment.amountCents)}`,
      },
    ],
  }));

  return { payment: updatedPayment, request: updatedRequest };
}

export async function declineBooking(
  bookingId: string,
  reason = "Declined by building team",
  actor = "staff:demo",
  deps?: FulfillmentDeps
): Promise<StaffActionResult> {
  const gateway = deps?.gateway ?? getPaymentGateway();
  const paymentRepo = deps?.paymentRepo ?? getPaymentRepository();
  const portalRepo = deps?.portalRepo ?? getPortalRepository();

  const payment = await paymentRepo.getByRequestId(bookingId);
  if (!payment || payment.purpose !== "space_booking") {
    throw new Error("Space booking payment not found.");
  }
  if (payment.status !== "authorized" || !payment.paymentIntentId) {
    throw new Error(
      `Booking cannot be declined while payment is in status "${payment.status}".`
    );
  }

  await gateway.cancelAuthorization(
    payment.paymentIntentId,
    `decline:${payment.id}`
  );

  const nowIso = new Date().toISOString();
  const updatedPayment = await paymentRepo.update(
    payment.id,
    payment.version,
    (cur) => ({
      ...cur,
      status: "released",
      events: [
        ...cur.events,
        {
          at: nowIso,
          type: "booking.declined_hold_released",
          data: {
            paymentIntentId: cur.paymentIntentId,
            reason,
            actor,
          },
        },
      ],
    })
  );

  const updatedRequest = await portalRepo.updateRequest(bookingId, (cur) => ({
    ...cur,
    lifecycleStatus: "declined",
    status: bookingStatusLabel("declined", updatedPayment.amountCents),
    declineReason: reason,
    audit: [
      ...(cur.audit ?? []),
      {
        at: nowIso,
        type: "booking.declined",
        actor,
        note: reason,
      },
    ],
  }));

  return { payment: updatedPayment, request: updatedRequest };
}

export async function cancelBookingByResident(
  bookingId: string,
  residentId: string,
  nowDate: Date = new Date(),
  deps?: FulfillmentDeps
): Promise<{
  payment: PaymentRecord | null;
  request: PortalRequestRecord;
  refundCents: number;
  retainedFeeCents: number;
}> {
  const gateway = deps?.gateway ?? getPaymentGateway();
  const paymentRepo = deps?.paymentRepo ?? getPaymentRepository();
  const portalRepo = deps?.portalRepo ?? getPortalRepository();

  const booking = await portalRepo.getRequest(bookingId);
  if (!booking || booking.kind !== "booking") {
    throw new Error("Booking not found.");
  }
  if (booking.residentId && booking.residentId !== residentId) {
    throw new Error("You do not have permission to cancel this reservation.");
  }
  if (guideBookingStarted(booking, nowDate)) {
    throw new Error("This reservation has already started.");
  }
  if (
    booking.lifecycleStatus === "cancelled" ||
    booking.lifecycleStatus === "declined"
  ) {
    throw new Error("This reservation is already closed.");
  }

  const payment = await paymentRepo.getByRequestId(bookingId);
  const nowIso = nowDate.toISOString();

  if (!payment) {
    const updated = await portalRepo.updateRequest(bookingId, (cur) => ({
      ...cur,
      lifecycleStatus: "cancelled",
      status: "Cancelled",
      audit: [
        ...(cur.audit ?? []),
        { at: nowIso, type: "booking.cancelled", actor: `resident:${residentId}` },
      ],
    }));
    if (!updated) {
      throw new Error("Booking not found.");
    }
    return {
      payment: null,
      request: updated,
      refundCents: 0,
      retainedFeeCents: 0,
    };
  }

  let updatedPayment = payment;
  let refundCents = 0;
  let retainedFeeCents = 0;
  let auditNote = "Cancelled by resident";

  if (payment.status === "authorized") {
    if (payment.paymentIntentId) {
      await gateway.cancelAuthorization(
        payment.paymentIntentId,
        `cancel-auth:${payment.id}`
      );
    }
    updatedPayment = await paymentRepo.update(
      payment.id,
      payment.version,
      (cur) => ({
        ...cur,
        status: "released",
        events: [
          ...cur.events,
          {
            at: nowIso,
            type: "booking.cancelled_hold_released",
            data: { paymentIntentId: cur.paymentIntentId },
          },
        ],
      })
    );
    auditNote = "Card hold released";
  } else if (payment.status === "captured") {
    if (!booking.eventDateIso || !booking.quote) {
      throw new Error("Booking terms are missing for refund calculation.");
    }
    const calc = refundForCancellation(
      {
        eventDateIso: booking.eventDateIso,
        totalCents: payment.amountCents,
        freeCancellationDays: booking.quote.freeCancellationDays,
        lateCancellationFeeCents: booking.quote.lateCancellationFeeCents,
      },
      nowDate
    );
    refundCents = calc.refundCents;
    retainedFeeCents = calc.retainedFeeCents;

    if (refundCents > 0 && payment.paymentIntentId) {
      await gateway.refund(
        payment.paymentIntentId,
        refundCents,
        `resident-cancel-refund:${payment.id}`
      );
    }

    const nextPaymentStatus =
      refundCents >= payment.amountCents
        ? "refunded"
        : refundCents > 0
          ? "partially_refunded"
          : payment.status;

    updatedPayment = await paymentRepo.update(
      payment.id,
      payment.version,
      (cur) => ({
        ...cur,
        status: nextPaymentStatus,
        refundedCents: cur.refundedCents + refundCents,
        events: [
          ...cur.events,
          {
            at: nowIso,
            type: "booking.cancelled_by_resident",
            data: {
              paymentIntentId: cur.paymentIntentId,
              refundCents,
              retainedFeeCents,
            },
          },
        ],
      })
    );
    auditNote =
      refundCents > 0
        ? `Refunded ${formatMoneyCents(refundCents)}${
            retainedFeeCents > 0
              ? ` (${formatMoneyCents(retainedFeeCents)} cancellation fee retained)`
              : ""
          }`
        : "No refund applicable";
  } else if (payment.status === "pending_payment") {
    if (payment.checkoutSessionId) {
      try {
        await gateway.expireCheckout(payment.checkoutSessionId);
      } catch {
        // Session may already be expired; safe to ignore.
      }
    }
    updatedPayment = await paymentRepo.update(
      payment.id,
      payment.version,
      (cur) => ({
        ...cur,
        status: "expired",
        events: [
          ...cur.events,
          {
            at: nowIso,
            type: "booking.cancelled_before_payment",
          },
        ],
      })
    );
  }

  const updatedRequest = await portalRepo.updateRequest(bookingId, (cur) => ({
    ...cur,
    lifecycleStatus: "cancelled",
    status: bookingStatusLabel("cancelled", payment.amountCents, refundCents),
    refundedCents: refundCents,
    audit: [
      ...(cur.audit ?? []),
      {
        at: nowIso,
        type: "booking.cancelled",
        actor: `resident:${residentId}`,
        note: auditNote,
      },
    ],
  }));

  if (!updatedRequest) {
    throw new Error("Booking not found.");
  }

  return {
    payment: updatedPayment,
    request: updatedRequest,
    refundCents,
    retainedFeeCents,
  };
}

export async function refundKeyRequest(
  requestId: string,
  actor = "staff:demo",
  deps?: FulfillmentDeps
): Promise<StaffActionResult> {
  const gateway = deps?.gateway ?? getPaymentGateway();
  const paymentRepo = deps?.paymentRepo ?? getPaymentRepository();
  const portalRepo = deps?.portalRepo ?? getPortalRepository();

  const payment = await paymentRepo.getByRequestId(requestId);
  if (!payment || payment.purpose !== "extra_key") {
    throw new Error("Extra key payment not found.");
  }
  if (payment.status !== "paid" || !payment.paymentIntentId) {
    throw new Error(
      `Key request cannot be refunded while payment is in status "${payment.status}".`
    );
  }

  await gateway.refund(
    payment.paymentIntentId,
    payment.amountCents,
    `refund-key:${payment.id}`
  );

  const nowIso = new Date().toISOString();
  const updatedPayment = await paymentRepo.update(
    payment.id,
    payment.version,
    (cur) => ({
      ...cur,
      status: "refunded",
      refundedCents: cur.amountCents,
      events: [
        ...cur.events,
        {
          at: nowIso,
          type: "key_request.refunded",
          data: {
            paymentIntentId: cur.paymentIntentId,
            refundedCents: cur.amountCents,
            actor,
          },
        },
      ],
    })
  );

  const updatedRequest = await portalRepo.updateRequest(requestId, (cur) => ({
    ...cur,
    lifecycleStatus: "refunded",
    status: "Refunded",
    refundedCents: updatedPayment.amountCents,
    meta: `Refunded ${formatMoneyCents(updatedPayment.amountCents, true)} to card`,
    audit: [
      ...(cur.audit ?? []),
      {
        at: nowIso,
        type: "key_request.refunded",
        actor,
        note: `Refunded ${formatMoneyCents(updatedPayment.amountCents, true)}`,
      },
    ],
  }));

  return { payment: updatedPayment, request: updatedRequest };
}

// TODO(production): run releaseExpiredAuthorizations() from a scheduled cron job in addition to lazy portal checks.
export async function releaseExpiredAuthorizations(
  options?: { nowDate?: Date; forceAll?: boolean; actor?: string } & FulfillmentDeps
): Promise<{ releasedCount: number; releasedPaymentIds: string[] }> {
  const gateway = options?.gateway ?? getPaymentGateway();
  const paymentRepo = options?.paymentRepo ?? getPaymentRepository();
  const portalRepo = options?.portalRepo ?? getPortalRepository();
  const nowDate = options?.nowDate ?? new Date();
  const nowMs = nowDate.getTime();
  const forceAll = options?.forceAll ?? false;
  const actor = options?.actor ?? "system:expiration";

  const allPayments = await paymentRepo.listAll();
  const candidates = allPayments.filter((p) => {
    if (p.purpose !== "space_booking" || p.status !== "authorized") {
      return false;
    }
    if (forceAll) {
      return true;
    }
    if (!p.approvalDeadline) {
      return false;
    }
    return new Date(p.approvalDeadline).getTime() <= nowMs;
  });

  const releasedPaymentIds: string[] = [];

  for (const payment of candidates) {
    try {
      if (payment.paymentIntentId) {
        await gateway.cancelAuthorization(
          payment.paymentIntentId,
          `expire-hold:${payment.id}`
        );
      }

      const nowIso = nowDate.toISOString();
      await paymentRepo.update(payment.id, payment.version, (cur) => ({
        ...cur,
        status: "released",
        events: [
          ...cur.events,
          {
            at: nowIso,
            type: "booking.authorization_expired",
            data: {
              paymentIntentId: cur.paymentIntentId,
              forced: forceAll,
              actor,
            },
          },
        ],
      }));

      await portalRepo.updateRequest(payment.requestId, (cur) => ({
        ...cur,
        lifecycleStatus: "declined",
        status: bookingStatusLabel("declined", payment.amountCents),
        declineReason: "Approval window expired — card hold released",
        audit: [
          ...(cur.audit ?? []),
          {
            at: nowIso,
            type: "booking.hold_expired",
            actor,
            note: "Approval window expired",
          },
        ],
      }));

      releasedPaymentIds.push(payment.id);
    } catch (err) {
      console.error("[payments] failed to release expired hold", {
        paymentId: payment.id,
        error: err instanceof Error ? err.name : "unknown",
      });
    }
  }

  return {
    releasedCount: releasedPaymentIds.length,
    releasedPaymentIds,
  };
}
