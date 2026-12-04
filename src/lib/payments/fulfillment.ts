import { formatMoneyCents } from "@/lib/clock";
import { getBookingApprovalDays } from "@/lib/env";
import { getPaymentGateway } from "@/lib/payments/gateway";
import type { PaymentGateway } from "@/lib/payments/gateway";
import { getPaymentRepository } from "@/lib/payments/repository";
import type { PaymentRepository } from "@/lib/payments/repository";
import type {
  CheckoutSnapshot,
  PaymentRecord,
  PaymentStatus,
} from "@/lib/payments/types";
import { getPortalRepository } from "@/lib/portal/repository";
import type {
  PortalRepository,
  PortalRequestRecord,
  RequestLifecycleStatus,
} from "@/lib/portal/repository";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface FulfillmentDeps {
  gateway?: PaymentGateway;
  paymentRepo?: PaymentRepository;
  portalRepo?: PortalRepository;
  bookingApprovalDays?: number;
}

export function computeApprovalDeadlineIso(
  createdAtIso: string,
  captureBeforeIso: string | undefined,
  approvalDays: number
): string {
  const createdMs = new Date(createdAtIso).getTime();
  const policyDeadlineMs = createdMs + approvalDays * MS_PER_DAY;

  if (!captureBeforeIso) {
    return new Date(policyDeadlineMs).toISOString();
  }

  const captureMinusOneDayMs =
    new Date(captureBeforeIso).getTime() - MS_PER_DAY;
  return new Date(Math.min(captureMinusOneDayMs, policyDeadlineMs)).toISOString();
}

export function formatKeyRequestMeta(
  baseDateLabel: string,
  amountCents: number,
  paymentStatus: PaymentStatus,
  cardLast4?: string
): string {
  const amount = formatMoneyCents(amountCents, true);
  if (paymentStatus === "paid") {
    const suffix = cardLast4 ? ` (card •••• ${cardLast4})` : "";
    return `Paid ${baseDateLabel} · ${amount} paid by card${suffix}`;
  }
  if (paymentStatus === "refunded" || paymentStatus === "partially_refunded") {
    return `Sent ${baseDateLabel} · ${amount} refunded`;
  }
  return `Sent ${baseDateLabel} · ${amount} payment pending`;
}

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

export async function syncCheckout(
  sessionId: string,
  options?: { stripeEventId?: string } & FulfillmentDeps
): Promise<{
  payment: PaymentRecord;
  request: PortalRequestRecord | null;
  changed: boolean;
} | null> {
  const gateway = options?.gateway ?? getPaymentGateway();
  const paymentRepo = options?.paymentRepo ?? getPaymentRepository();
  const portalRepo = options?.portalRepo ?? getPortalRepository();
  const approvalDays =
    options?.bookingApprovalDays ?? getBookingApprovalDays();

  let snapshot: CheckoutSnapshot;
  try {
    snapshot = await gateway.retrieveCheckout(sessionId);
  } catch (err) {
    console.error("[payments] syncCheckout retrieve failed", {
      sessionId,
      error: err instanceof Error ? err.message : "unknown",
    });
    return null;
  }

  let payment = await paymentRepo.getBySession(sessionId);
  if (!payment && snapshot.paymentId) {
    payment = await paymentRepo.get(snapshot.paymentId);
  }
  if (!payment) {
    return null;
  }

  let targetStatus: PaymentStatus = payment.status;
  let targetRefundedCents = payment.refundedCents;
  let targetCaptureBefore = payment.captureBefore;
  let targetApprovalDeadline = payment.approvalDeadline;

  const refundedFromSnapshot = snapshot.amountRefundedCents ?? 0;

  if (payment.purpose === "extra_key") {
    if (refundedFromSnapshot > 0) {
      targetRefundedCents = Math.max(targetRefundedCents, refundedFromSnapshot);
      targetStatus =
        targetRefundedCents >= payment.amountCents
          ? "refunded"
          : "partially_refunded";
    } else if (
      snapshot.paymentStatus === "paid" ||
      snapshot.paymentIntentStatus === "succeeded"
    ) {
      if (
        payment.status !== "refunded" &&
        payment.status !== "partially_refunded"
      ) {
        targetStatus = "paid";
      }
    } else if (
      snapshot.sessionStatus === "expired" &&
      payment.status === "pending_payment"
    ) {
      targetStatus = "expired";
    }
  } else {
    // space_booking (manual capture hold)
    if (refundedFromSnapshot > 0) {
      targetRefundedCents = Math.max(targetRefundedCents, refundedFromSnapshot);
      targetStatus =
        targetRefundedCents >= payment.amountCents
          ? "refunded"
          : "partially_refunded";
    } else if (snapshot.paymentIntentStatus === "requires_capture") {
      if (
        payment.status === "pending_payment" ||
        payment.status === "expired" ||
        payment.status === "failed"
      ) {
        targetStatus = "authorized";
      }
      if (snapshot.captureBefore) {
        targetCaptureBefore = snapshot.captureBefore;
      }
      targetApprovalDeadline = computeApprovalDeadlineIso(
        payment.createdAt,
        targetCaptureBefore,
        approvalDays
      );
    } else if (snapshot.paymentIntentStatus === "succeeded") {
      if (
        payment.status !== "refunded" &&
        payment.status !== "partially_refunded"
      ) {
        targetStatus = "captured";
      }
    } else if (snapshot.paymentIntentStatus === "canceled") {
      if (
        payment.status !== "refunded" &&
        payment.status !== "partially_refunded"
      ) {
        targetStatus = "released";
      }
    } else if (
      snapshot.sessionStatus === "expired" &&
      payment.status === "pending_payment"
    ) {
      targetStatus = "expired";
    }
  }

  const nextPaymentIntentId = snapshot.paymentIntentId ?? payment.paymentIntentId;
  const nextCardBrand = snapshot.cardBrand ?? payment.cardBrand;
  const nextCardLast4 = snapshot.cardLast4 ?? payment.cardLast4;

  const paymentChanged =
    targetStatus !== payment.status ||
    targetRefundedCents !== payment.refundedCents ||
    nextPaymentIntentId !== payment.paymentIntentId ||
    targetCaptureBefore !== payment.captureBefore ||
    targetApprovalDeadline !== payment.approvalDeadline ||
    nextCardBrand !== payment.cardBrand ||
    nextCardLast4 !== payment.cardLast4;

  let updatedPayment = payment;
  if (paymentChanged) {
    const nowIso = new Date().toISOString();
    updatedPayment = await paymentRepo.update(
      payment.id,
      payment.version,
      (cur) => ({
        ...cur,
        status: targetStatus,
        refundedCents: targetRefundedCents,
        paymentIntentId: nextPaymentIntentId,
        captureBefore: targetCaptureBefore,
        approvalDeadline: targetApprovalDeadline,
        cardBrand: nextCardBrand,
        cardLast4: nextCardLast4,
        events: [
          ...cur.events,
          {
            at: nowIso,
            type: `checkout.synced.${targetStatus}`,
            ...(options?.stripeEventId
              ? { stripeEventId: options.stripeEventId }
              : {}),
            data: {
              sessionId,
              paymentIntentId: nextPaymentIntentId,
              sessionStatus: snapshot.sessionStatus,
              paymentStatus: snapshot.paymentStatus,
              paymentIntentStatus: snapshot.paymentIntentStatus,
            },
          },
        ],
      })
    );
  }

  const updatedRequest = await syncRequestFromPayment(
    updatedPayment,
    portalRepo,
    options?.stripeEventId
  );

  return {
    payment: updatedPayment,
    request: updatedRequest,
    changed: paymentChanged,
  };
}

async function syncRequestFromPayment(
  payment: PaymentRecord,
  portalRepo: PortalRepository,
  stripeEventId?: string
): Promise<PortalRequestRecord | null> {
  const existing = await portalRepo.getRequest(payment.requestId);
  if (!existing) {
    return null;
  }

  let nextLifecycle = existing.lifecycleStatus;
  let nextStatus = existing.status;
  let nextMeta = existing.meta;

  if (payment.purpose === "extra_key") {
    if (payment.status === "paid") {
      nextLifecycle = "paid_pending_pickup";
      nextStatus = "Paid";
      const suffix = payment.cardLast4 ? ` (•••• ${payment.cardLast4})` : "";
      nextMeta = `Paid by card${suffix} · ${formatMoneyCents(payment.amountCents, true)} · ready in 2 business days`;
    } else if (
      payment.status === "refunded" ||
      payment.status === "partially_refunded"
    ) {
      nextLifecycle = "refunded";
      nextStatus = "Refunded";
      nextMeta = `Refunded ${formatMoneyCents(payment.refundedCents || payment.amountCents, true)} to card`;
    } else if (payment.status === "expired" || payment.status === "failed") {
      nextLifecycle = "payment_not_completed";
      nextStatus = "Payment pending";
    }
  } else {
    // space_booking
    if (payment.status === "authorized") {
      nextLifecycle = "pending_approval";
      nextStatus = bookingStatusLabel("pending_approval", payment.amountCents);
    } else if (payment.status === "captured") {
      nextLifecycle = "approved";
      nextStatus = bookingStatusLabel("approved", payment.amountCents);
    } else if (payment.status === "released") {
      if (existing.lifecycleStatus !== "cancelled") {
        nextLifecycle = "declined";
        nextStatus = bookingStatusLabel("declined", payment.amountCents);
      } else {
        nextStatus = "Cancelled";
      }
    } else if (
      payment.status === "refunded" ||
      payment.status === "partially_refunded"
    ) {
      nextLifecycle = "cancelled";
      nextStatus = bookingStatusLabel(
        "cancelled",
        payment.amountCents,
        payment.refundedCents
      );
    } else if (payment.status === "expired" || payment.status === "failed") {
      if (
        existing.lifecycleStatus === "pending_payment" ||
        !existing.lifecycleStatus
      ) {
        nextLifecycle = "payment_not_completed";
        nextStatus = bookingStatusLabel("payment_not_completed");
      }
    }
  }

  const unchanged =
    nextLifecycle === existing.lifecycleStatus &&
    nextStatus === existing.status &&
    nextMeta === existing.meta &&
    payment.approvalDeadline === existing.approvalDeadlineIso &&
    payment.refundedCents === (existing.refundedCents ?? 0);

  if (unchanged) {
    return existing;
  }

  const nowIso = new Date().toISOString();
  return portalRepo.updateRequest(existing.id, (cur) => ({
    ...cur,
    lifecycleStatus: nextLifecycle,
    status: nextStatus,
    meta: nextMeta,
    refundedCents: payment.refundedCents,
    ...(payment.approvalDeadline
      ? { approvalDeadlineIso: payment.approvalDeadline }
      : {}),
    audit: [
      ...(cur.audit ?? []),
      {
        at: nowIso,
        type: `payment.${payment.status}`,
        actor: stripeEventId ? "stripe:webhook" : "stripe:sync",
        ...(stripeEventId ? { note: `event:${stripeEventId}` } : {}),
      },
    ],
  }));
}

export async function recordPaymentFailed(
  paymentIntentId: string,
  stripeEventId: string,
  failureCode?: string,
  deps?: FulfillmentDeps
): Promise<PaymentRecord | null> {
  const paymentRepo = deps?.paymentRepo ?? getPaymentRepository();
  const payment = await paymentRepo.getByIntent(paymentIntentId);
  if (!payment) {
    return null;
  }
  const nowIso = new Date().toISOString();
  return paymentRepo.update(payment.id, payment.version, (cur) => ({
    ...cur,
    status: cur.status === "pending_payment" ? "failed" : cur.status,
    events: [
      ...cur.events,
      {
        at: nowIso,
        type: "payment_intent.payment_failed",
        stripeEventId,
        data: {
          paymentIntentId,
          ...(failureCode ? { failureCode } : {}),
        },
      },
    ],
  }));
}

export async function recordPaymentCanceled(
  paymentIntentId: string,
  stripeEventId: string,
  deps?: FulfillmentDeps
): Promise<PaymentRecord | null> {
  const paymentRepo = deps?.paymentRepo ?? getPaymentRepository();
  const portalRepo = deps?.portalRepo ?? getPortalRepository();
  const payment = await paymentRepo.getByIntent(paymentIntentId);
  if (!payment) {
    return null;
  }
  if (
    payment.status === "released" ||
    payment.status === "refunded" ||
    payment.status === "partially_refunded"
  ) {
    return payment;
  }

  const nowIso = new Date().toISOString();
  const updated = await paymentRepo.update(
    payment.id,
    payment.version,
    (cur) => ({
      ...cur,
      status: "released",
      events: [
        ...cur.events,
        {
          at: nowIso,
          type: "payment_intent.canceled",
          stripeEventId,
          data: { paymentIntentId },
        },
      ],
    })
  );
  await syncRequestFromPayment(updated, portalRepo, stripeEventId);
  return updated;
}

export async function recordChargeRefunded(
  paymentIntentId: string,
  amountRefundedCents: number,
  stripeEventId: string,
  deps?: FulfillmentDeps
): Promise<PaymentRecord | null> {
  const paymentRepo = deps?.paymentRepo ?? getPaymentRepository();
  const portalRepo = deps?.portalRepo ?? getPortalRepository();
  const payment = await paymentRepo.getByIntent(paymentIntentId);
  if (!payment) {
    return null;
  }

  const clampedRefund = Math.min(
    payment.amountCents,
    Math.max(payment.refundedCents, amountRefundedCents)
  );
  const nextStatus: PaymentStatus =
    clampedRefund >= payment.amountCents ? "refunded" : "partially_refunded";

  if (
    payment.status === nextStatus &&
    payment.refundedCents === clampedRefund
  ) {
    return payment;
  }

  const nowIso = new Date().toISOString();
  const updated = await paymentRepo.update(
    payment.id,
    payment.version,
    (cur) => ({
      ...cur,
      status: nextStatus,
      refundedCents: clampedRefund,
      events: [
        ...cur.events,
        {
          at: nowIso,
          type: "charge.refunded",
          stripeEventId,
          data: { paymentIntentId, amountRefundedCents: clampedRefund },
        },
      ],
    })
  );
  await syncRequestFromPayment(updated, portalRepo, stripeEventId);
  return updated;
}

export async function recordChargeDispute(
  paymentIntentId: string,
  disputeId: string,
  stripeEventId: string,
  deps?: FulfillmentDeps
): Promise<PaymentRecord | null> {
  const paymentRepo = deps?.paymentRepo ?? getPaymentRepository();
  const portalRepo = deps?.portalRepo ?? getPortalRepository();
  const payment = await paymentRepo.getByIntent(paymentIntentId);
  if (!payment) {
    return null;
  }

  // TODO(staff): notify building team / management immediately when a dispute is opened.
  const nowIso = new Date().toISOString();
  const updated = await paymentRepo.update(
    payment.id,
    payment.version,
    (cur) => ({
      ...cur,
      disputeId,
      needsReview: true,
      events: [
        ...cur.events,
        {
          at: nowIso,
          type: "charge.dispute.created",
          stripeEventId,
          data: { paymentIntentId, disputeId },
        },
      ],
    })
  );

  await portalRepo.updateRequest(payment.requestId, (cur) => ({
    ...cur,
    audit: [
      ...(cur.audit ?? []),
      {
        at: nowIso,
        type: "payment.dispute_created",
        actor: "stripe:webhook",
        note: `dispute:${disputeId}`,
      },
    ],
  }));

  return updated;
}
