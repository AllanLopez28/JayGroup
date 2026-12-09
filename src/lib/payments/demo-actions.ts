"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { formatMoneyCents } from "@/lib/clock";
import { getPaymentsMode } from "@/lib/env";
import {
  approveBooking,
  declineBooking,
  refundKeyRequest,
  releaseExpiredAuthorizations,
} from "@/lib/payments/actions";
import {
  bookingStatusLabel,
  recordPaymentFailed,
  syncCheckout,
} from "@/lib/payments/fulfillment";
import { getPaymentGateway } from "@/lib/payments/gateway";
import {
  completeMockCheckoutSession,
  getMockCheckoutSession,
} from "@/lib/payments/mock-gateway";
import { getPaymentRepository } from "@/lib/payments/repository";
import { requireResident } from "@/lib/portal/context";
import { getPortalRepository } from "@/lib/portal/repository";
import { isDemoPanelEnabled } from "@/lib/renewals";

function revalidateAllPortal(): void {
  revalidatePath("/resident-portal/dashboard", "layout");
  revalidatePath("/resident-portal/dashboard");
  revalidatePath("/resident-portal/dashboard/extra-key");
  revalidatePath("/resident-portal/dashboard/amenities");
  revalidatePath("/resident-portal/dashboard/payments");
}

function assertDemoEnabled(): void {
  if (!isDemoPanelEnabled()) {
    throw new Error("Demo payment actions are disabled in this environment.");
  }
}

export async function submitMockCheckoutAction(
  sessionId: string,
  outcome: "pay" | "decline" | "cancel"
): Promise<{ error?: string }> {
  if (getPaymentsMode() !== "mock") {
    return { error: "Mock checkout is only enabled in PAYMENTS_MODE=mock." };
  }

  if (outcome !== "pay" && outcome !== "decline" && outcome !== "cancel") {
    return { error: "Choose an option." };
  }
  const auth = await requireResident();
  if (!auth.ok) {
    return { error: auth.error };
  }
  if (typeof sessionId !== "string" || sessionId.length > 120) {
    return { error: "Checkout session not found." };
  }

  const residentId = auth.ctx.residentRef;
  const paymentRepo = getPaymentRepository();
  const payment = await paymentRepo.getBySession(sessionId);
  if (!payment || payment.residentId !== residentId) {
    return { error: "Checkout session not found." };
  }

  const mockSession = await getMockCheckoutSession(sessionId);
  if (!mockSession || mockSession.sessionStatus !== "open") {
    return { error: "Mock checkout session expired or not found." };
  }

  const { redirectPath, state } = await completeMockCheckoutSession(
    sessionId,
    outcome,
    auth.ctx.now
  );

  if (outcome === "pay") {
    await syncCheckout(sessionId, {
      stripeEventId: `evt_mock_${crypto.randomUUID().slice(0, 8)}`,
    });
  } else if (outcome === "decline") {
    await recordPaymentFailed(
      state.paymentIntentId,
      `evt_mock_${crypto.randomUUID().slice(0, 8)}`,
      "card_declined"
    );
  }

  revalidateAllPortal();
  redirect(redirectPath);
}

export async function demoApproveBookingAction(
  bookingId: string
): Promise<{ ok: boolean; toast?: string; error?: string }> {
  assertDemoEnabled();
  try {
    const res = await approveBooking(bookingId, "staff:demo");
    revalidateAllPortal();
    return {
      ok: true,
      toast: `Approved and captured ${formatMoneyCents(res.payment.amountCents)}.`,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Could not approve booking.",
    };
  }
}

export async function demoDeclineBookingAction(
  bookingId: string
): Promise<{ ok: boolean; toast?: string; error?: string }> {
  assertDemoEnabled();
  try {
    await declineBooking(bookingId, "Declined by building team", "staff:demo");
    revalidateAllPortal();
    return {
      ok: true,
      toast: "Booking declined and card hold released.",
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Could not decline booking.",
    };
  }
}

export async function demoRefundPaymentAction(
  paymentId: string
): Promise<{ ok: boolean; toast?: string; error?: string }> {
  assertDemoEnabled();
  const paymentRepo = getPaymentRepository();
  const portalRepo = getPortalRepository();

  try {
    const payment = await paymentRepo.get(paymentId);
    if (!payment) {
      return { ok: false, error: "Payment not found." };
    }

    if (payment.purpose === "extra_key") {
      await refundKeyRequest(payment.requestId, "staff:demo");
      revalidateAllPortal();
      return {
        ok: true,
        toast: `Refunded ${formatMoneyCents(payment.amountCents, true)}.`,
      };
    }

    if (payment.status !== "captured" || !payment.paymentIntentId) {
      return {
        ok: false,
        error: `Cannot refund payment in status "${payment.status}".`,
      };
    }

    const remainingCents = payment.amountCents - payment.refundedCents;
    if (remainingCents <= 0) {
      return { ok: false, error: "Payment has already been fully refunded." };
    }

    const gateway = getPaymentGateway();
    await gateway.refund(
      payment.paymentIntentId,
      remainingCents,
      `demo-refund:${payment.id}:${payment.version}`
    );

    const nowIso = new Date().toISOString();
    await paymentRepo.update(payment.id, payment.version, (cur) => ({
      ...cur,
      status: "refunded",
      refundedCents: cur.amountCents,
      events: [
        ...cur.events,
        {
          at: nowIso,
          type: "payment.refunded_by_staff",
          data: {
            paymentIntentId: cur.paymentIntentId,
            refundedCents: remainingCents,
          },
        },
      ],
    }));

    await portalRepo.updateRequest(payment.requestId, (cur) => ({
      ...cur,
      lifecycleStatus: "cancelled",
      status: bookingStatusLabel(
        "cancelled",
        payment.amountCents,
        payment.amountCents
      ),
      refundedCents: payment.amountCents,
      audit: [
        ...(cur.audit ?? []),
        {
          at: nowIso,
          type: "booking.refunded_by_staff",
          actor: "staff:demo",
          note: `Refunded ${formatMoneyCents(remainingCents)}`,
        },
      ],
    }));

    revalidateAllPortal();
    return {
      ok: true,
      toast: `Refunded ${formatMoneyCents(remainingCents, true)}.`,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Refund failed.",
    };
  }
}

export async function demoExpireHoldsNowAction(): Promise<{
  ok: boolean;
  toast?: string;
  error?: string;
}> {
  assertDemoEnabled();
  try {
    const res = await releaseExpiredAuthorizations({
      forceAll: true,
      actor: "staff:demo",
    });
    revalidateAllPortal();
    return {
      ok: true,
      toast:
        res.releasedCount > 0
          ? `Released ${res.releasedCount} card hold${res.releasedCount === 1 ? "" : "s"}.`
          : "No active card holds to release.",
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Could not release holds.",
    };
  }
}
