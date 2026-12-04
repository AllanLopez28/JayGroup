"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import type { Session } from "@/lib/auth/types";
import {
  formatDateNY,
  formatHour24,
  formatMoneyCents,
  todayIso,
} from "@/lib/clock";
import { loungeAgreementData } from "@/lib/data/lounge-agreement";
import { portalDemoData } from "@/lib/data/portal-demo";
import { cancelBookingByResident } from "@/lib/payments/actions";
import { getPaymentGateway } from "@/lib/payments/gateway";
import { priceBooking, priceExtraKey } from "@/lib/payments/pricing";
import { checkCheckoutRateLimit } from "@/lib/payments/rate-limit";
import { getPaymentRepository } from "@/lib/payments/repository";
import type { PaymentRecord } from "@/lib/payments/types";
import { getPortalRepository } from "@/lib/portal/repository";
import { getNotificationService } from "@/lib/renewals";

const GENERIC_CHECKOUT_ERROR =
  "We couldn't start the payment. Please try again.";
const RATE_LIMIT_ERROR =
  "Too many checkout attempts. Please wait a few minutes and try again.";
const SESSION_REUSE_BUFFER_MS = 60 * 1000;

function resolveResidentContext(session: Session): {
  residentId: string;
  customerEmail: string;
  unitLabel: string;
} {
  const email =
    session.email &&
    session.email.includes("@") &&
    !session.email.endsWith(".local")
      ? session.email
      : portalDemoData.primaryResident.email;

  return {
    residentId: portalDemoData.primaryResident.id,
    customerEmail: email,
    unitLabel: portalDemoData.building.unit,
  };
}

function isCheckoutReusable(payment: PaymentRecord): boolean {
  if (
    payment.status !== "pending_payment" ||
    !payment.checkoutUrl ||
    !payment.checkoutExpiresAt
  ) {
    return false;
  }
  return (
    new Date(payment.checkoutExpiresAt).getTime() >
    Date.now() + SESSION_REUSE_BUFFER_MS
  );
}

function revalidatePortalPaths(): void {
  revalidatePath("/resident-portal/dashboard", "layout");
  revalidatePath("/resident-portal/dashboard");
  revalidatePath("/resident-portal/dashboard/extra-key");
  revalidatePath("/resident-portal/dashboard/amenities");
  revalidatePath("/resident-portal/dashboard/payments");
}

export interface ExtraKeyActionState {
  status: "idle" | "ok" | "error";
  requestTitle?: string;
  error?: string;
  seq: number;
}

export async function requestExtraKey(
  prevState: ExtraKeyActionState,
  formData: FormData
): Promise<ExtraKeyActionState> {
  const seq = prevState.seq + 1;
  const session = await getSession();
  if (!session) {
    return { status: "error", error: "Please sign in again to continue.", seq };
  }

  const { residentId, customerEmail, unitLabel } =
    resolveResidentContext(session);

  const keyTypeId = String(formData.get("keyType") ?? "");
  const qty = Number(formData.get("quantity") ?? 0);
  const reason = String(formData.get("reason") ?? "").trim();

  const keyType = portalDemoData.keys.types.find((k) => k.id === keyTypeId);
  if (!keyType) {
    return { status: "error", error: "Please choose a valid key type.", seq };
  }

  if (
    !Number.isInteger(qty) ||
    qty < portalDemoData.keys.minQty ||
    qty > portalDemoData.keys.maxQty
  ) {
    return {
      status: "error",
      error: `Choose between ${portalDemoData.keys.minQty} and ${portalDemoData.keys.maxQty} keys.`,
      seq,
    };
  }

  if (reason.length > 300) {
    return {
      status: "error",
      error: "Reason must be 300 characters or fewer.",
      seq,
    };
  }

  const pricing = priceExtraKey(keyTypeId, qty);
  const portalRepo = getPortalRepository();
  const paymentRepo = getPaymentRepository();

  // Reuse an open, non-expired Checkout session if the resident already has an identical unpaid request.
  const existingRequests = await portalRepo.listRequests("key", residentId);
  for (const existingReq of existingRequests) {
    if (
      existingReq.keyTypeId === keyTypeId &&
      existingReq.quantity === qty &&
      existingReq.paymentId &&
      (existingReq.lifecycleStatus === "pending_payment" ||
        existingReq.lifecycleStatus === "payment_not_completed")
    ) {
      const existingPayment = await paymentRepo.get(existingReq.paymentId);
      if (existingPayment && isCheckoutReusable(existingPayment)) {
        redirect(existingPayment.checkoutUrl!);
      }
    }
  }

  const rate = checkCheckoutRateLimit(residentId);
  if (!rate.allowed) {
    return { status: "error", error: RATE_LIMIT_ERROR, seq };
  }

  const requestId = crypto.randomUUID();
  const paymentId = crypto.randomUUID();
  const nowIso = new Date().toISOString();
  const today = todayIso("portal");
  const title = `${qty} × ${keyType.label}`;
  const meta = `Sent ${formatDateNY(today)} · ${formatMoneyCents(pricing.totalCents, true)} payment pending`;

  await portalRepo.addRequest({
    id: requestId,
    kind: "key",
    residentId,
    paymentId,
    title,
    meta,
    status: "Payment pending",
    lifecycleStatus: "pending_payment",
    feeCents: pricing.totalCents,
    keyTypeId,
    quantity: qty,
    createdAtIso: nowIso,
    audit: [
      {
        at: nowIso,
        type: "key_request.created",
        actor: `resident:${residentId}`,
      },
    ],
  });

  const payment = await paymentRepo.create({
    id: paymentId,
    purpose: "extra_key",
    requestId,
    residentId,
    unitLabel,
    amountCents: pricing.totalCents,
    currency: "usd",
    lineItems: pricing.lineItems,
    status: "pending_payment",
    refundedCents: 0,
    version: 1,
    createdAt: nowIso,
    updatedAt: nowIso,
    events: [
      {
        at: nowIso,
        type: "payment.created",
        data: { purpose: "extra_key", amountCents: pricing.totalCents },
      },
    ],
  });

  let checkoutUrl: string;
  try {
    const gateway = getPaymentGateway();
    const created = await gateway.createCheckout({
      payment,
      customerEmail,
      manualCapture: false,
      successPath: "/resident-portal/dashboard/extra-key",
      cancelPath: "/resident-portal/dashboard/extra-key",
      idempotencyKey: `checkout:${payment.id}`,
    });
    checkoutUrl = created.url;

    await paymentRepo.update(payment.id, payment.version, (cur) => ({
      ...cur,
      checkoutSessionId: created.sessionId,
      checkoutUrl: created.url,
      checkoutExpiresAt: created.expiresAt,
      events: [
        ...cur.events,
        {
          at: new Date().toISOString(),
          type: "checkout.session_created",
          data: { sessionId: created.sessionId },
        },
      ],
    }));
  } catch (err) {
    console.error("[payments] failed to create extra-key checkout", {
      paymentId: payment.id,
      requestId,
      error: err instanceof Error ? err.message : "unknown",
    });
    await portalRepo.updateRequest(requestId, (cur) => ({
      ...cur,
      lifecycleStatus: "payment_not_completed",
      status: "Payment pending",
    }));
    return { status: "error", error: GENERIC_CHECKOUT_ERROR, seq };
  }

  revalidatePortalPaths();
  redirect(checkoutUrl);
}

export interface AmenityBookingActionState {
  status: "idle" | "ok" | "error";
  summaryTitle?: string;
  error?: string;
  fieldError?: "date" | "start" | "consent";
  seq: number;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function requestAmenityBooking(
  prevState: AmenityBookingActionState,
  formData: FormData
): Promise<AmenityBookingActionState> {
  const seq = prevState.seq + 1;
  const session = await getSession();
  if (!session) {
    return { status: "error", error: "Please sign in again to continue.", seq };
  }

  const { residentId, customerEmail, unitLabel } =
    resolveResidentContext(session);

  const spaceId = String(formData.get("spaceId") ?? "");
  const dateIso = String(formData.get("date") ?? "");
  const guests = String(formData.get("guests") ?? "");
  const duration = Number(formData.get("duration") ?? 0);
  const startHour = Number(formData.get("startHour") ?? NaN);
  const agreedToTerms = formData.get("agreedToTerms") === "true";

  const space = portalDemoData.spaces.items.find((s) => s.id === spaceId);
  if (!space) {
    return { status: "error", error: "Selected space is not available.", seq };
  }

  const today = todayIso("portal");
  if (!ISO_DATE_RE.test(dateIso) || dateIso < today) {
    return {
      status: "error",
      fieldError: "date",
      error: `Choose ${formatDateNY(today, {
        month: "long",
        day: "numeric",
        year: "numeric",
      })} or a later date.`,
      seq,
    };
  }

  const validDurations: readonly number[] = portalDemoData.spaces.durations;
  if (!validDurations.includes(duration)) {
    return { status: "error", error: "Choose a valid duration.", seq };
  }

  const validStarts: readonly number[] = portalDemoData.spaces.startHours;
  if (
    !Number.isInteger(startHour) ||
    !validStarts.includes(startHour) ||
    startHour < space.openHour ||
    startHour + duration > space.closeHour
  ) {
    return {
      status: "error",
      fieldError: "start",
      error: "Choose an available start time.",
      seq,
    };
  }

  const validGuests: readonly string[] = portalDemoData.spaces.guestRanges;
  if (!validGuests.includes(guests)) {
    return { status: "error", error: "Choose a valid guest count.", seq };
  }

  if (!agreedToTerms) {
    return {
      status: "error",
      fieldError: "consent",
      error: "Please read and accept the terms before confirming.",
      seq,
    };
  }

  const timeRange = `${formatHour24(startHour)}–${formatHour24(startHour + duration)}`;
  const shortDate = formatDateNY(dateIso, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  const title = `${space.name} · ${shortDate} · ${timeRange}`;
  const acceptedAtIso = new Date().toISOString();
  const portalRepo = getPortalRepository();

  // Free spaces: bypass Stripe and keep the existing reservation request flow.
  if (!space.pricing) {
    const meta = `Requested ${formatDateNY(today)} · ${guests}`;
    await portalRepo.addRequest({
      id: crypto.randomUUID(),
      kind: "booking",
      residentId,
      title,
      meta,
      status: "Requested",
      lifecycleStatus: "requested",
      spaceId: space.id,
      eventDateIso: dateIso,
      startHour,
      durationHours: duration,
      guests,
      createdAtIso: acceptedAtIso,
      audit: [
        {
          at: acceptedAtIso,
          type: "booking.requested",
          actor: `resident:${residentId}`,
        },
      ],
    });

    await getNotificationService().send(
      portalDemoData.buildingTeam.email,
      `Space reservation request · ${space.name}`,
      `${title} (${guests})`
    );

    revalidatePortalPaths();
    return { status: "ok", summaryTitle: title, seq };
  }

  // Paid spaces (Resident Lounge): compute total server-side and open Stripe Checkout with manual capture hold.
  const pricing = priceBooking(space.id, duration, { dateIso, startHour });
  const paymentRepo = getPaymentRepository();

  const rate = checkCheckoutRateLimit(residentId);
  if (!rate.allowed) {
    return { status: "error", error: RATE_LIMIT_ERROR, seq };
  }

  const requestId = crypto.randomUUID();
  const paymentId = crypto.randomUUID();
  const meta = `Requested ${formatDateNY(today)} · ${guests} · ${formatMoneyCents(pricing.totalCents)}`;

  await portalRepo.addRequest({
    id: requestId,
    kind: "booking",
    residentId,
    paymentId,
    title,
    meta,
    status: "Payment not completed",
    lifecycleStatus: "pending_payment",
    feeCents: pricing.totalCents,
    spaceId: space.id,
    eventDateIso: dateIso,
    startHour,
    durationHours: duration,
    guests,
    createdAtIso: acceptedAtIso,
    agreementVersion: loungeAgreementData.version,
    agreementAcceptedAtIso: acceptedAtIso,
    audit: [
      {
        at: acceptedAtIso,
        type: "booking.created_pending_hold",
        actor: `resident:${residentId}`,
        note: `Agreement ${loungeAgreementData.version} accepted`,
      },
    ],
  });

  const payment = await paymentRepo.create({
    id: paymentId,
    purpose: "space_booking",
    requestId,
    residentId,
    unitLabel,
    amountCents: pricing.totalCents,
    currency: "usd",
    lineItems: pricing.lineItems,
    status: "pending_payment",
    refundedCents: 0,
    version: 1,
    createdAt: acceptedAtIso,
    updatedAt: acceptedAtIso,
    events: [
      {
        at: acceptedAtIso,
        type: "payment.created",
        data: {
          purpose: "space_booking",
          amountCents: pricing.totalCents,
          manualCapture: true,
        },
      },
    ],
  });

  let checkoutUrl: string;
  try {
    const gateway = getPaymentGateway();
    const created = await gateway.createCheckout({
      payment,
      customerEmail,
      manualCapture: true,
      successPath: "/resident-portal/dashboard/amenities",
      cancelPath: "/resident-portal/dashboard/amenities",
      idempotencyKey: `checkout:${payment.id}`,
    });
    checkoutUrl = created.url;

    await paymentRepo.update(payment.id, payment.version, (cur) => ({
      ...cur,
      checkoutSessionId: created.sessionId,
      checkoutUrl: created.url,
      checkoutExpiresAt: created.expiresAt,
      events: [
        ...cur.events,
        {
          at: new Date().toISOString(),
          type: "checkout.session_created",
          data: { sessionId: created.sessionId, manualCapture: true },
        },
      ],
    }));
  } catch (err) {
    console.error("[payments] failed to create booking checkout", {
      paymentId: payment.id,
      requestId,
      error: err instanceof Error ? err.message : "unknown",
    });
    await portalRepo.updateRequest(requestId, (cur) => ({
      ...cur,
      lifecycleStatus: "payment_not_completed",
      status: "Payment not completed",
    }));
    return { status: "error", error: GENERIC_CHECKOUT_ERROR, seq };
  }

  revalidatePortalPaths();
  redirect(checkoutUrl);
}

export async function resumeCheckoutForRequest(
  requestId: string
): Promise<{ error?: string }> {
  const session = await getSession();
  if (!session) {
    return { error: "Please sign in again to continue." };
  }

  const { residentId, customerEmail } = resolveResidentContext(session);
  const portalRepo = getPortalRepository();
  const paymentRepo = getPaymentRepository();

  const reqRecord = await portalRepo.getRequest(requestId);
  if (!reqRecord || (reqRecord.residentId && reqRecord.residentId !== residentId)) {
    return { error: "Request not found." };
  }

  const payment = reqRecord.paymentId
    ? await paymentRepo.get(reqRecord.paymentId)
    : await paymentRepo.getByRequestId(requestId);
  if (!payment || payment.residentId !== residentId) {
    return { error: "Payment record not found." };
  }

  if (
    payment.status !== "pending_payment" &&
    payment.status !== "expired" &&
    payment.status !== "failed"
  ) {
    return { error: "This payment has already been processed." };
  }

  if (isCheckoutReusable(payment)) {
    redirect(payment.checkoutUrl!);
  }

  const rate = checkCheckoutRateLimit(residentId);
  if (!rate.allowed) {
    return { error: RATE_LIMIT_ERROR };
  }

  const isBooking = payment.purpose === "space_booking";
  const path = isBooking
    ? "/resident-portal/dashboard/amenities"
    : "/resident-portal/dashboard/extra-key";

  let checkoutUrl: string;
  try {
    const gateway = getPaymentGateway();
    const created = await gateway.createCheckout({
      payment,
      customerEmail,
      manualCapture: isBooking,
      successPath: path,
      cancelPath: path,
      idempotencyKey: `checkout:${payment.id}:retry:${payment.version}`,
    });
    checkoutUrl = created.url;

    await paymentRepo.update(payment.id, payment.version, (cur) => ({
      ...cur,
      status: "pending_payment",
      checkoutSessionId: created.sessionId,
      checkoutUrl: created.url,
      checkoutExpiresAt: created.expiresAt,
      events: [
        ...cur.events,
        {
          at: new Date().toISOString(),
          type: "checkout.session_retried",
          data: { sessionId: created.sessionId },
        },
      ],
    }));
  } catch (err) {
    console.error("[payments] failed to resume checkout", {
      paymentId: payment.id,
      requestId,
      error: err instanceof Error ? err.message : "unknown",
    });
    return { error: GENERIC_CHECKOUT_ERROR };
  }

  revalidatePortalPaths();
  redirect(checkoutUrl);
}

export async function cancelResidentBookingAction(
  bookingId: string
): Promise<{
  ok: boolean;
  refundCents?: number;
  retainedFeeCents?: number;
  error?: string;
}> {
  const session = await getSession();
  if (!session) {
    return { ok: false, error: "Please sign in again to continue." };
  }

  const { residentId } = resolveResidentContext(session);
  try {
    const result = await cancelBookingByResident(bookingId, residentId);
    revalidatePortalPaths();
    return {
      ok: true,
      refundCents: result.refundCents,
      retainedFeeCents: result.retainedFeeCents,
    };
  } catch (err) {
    console.error("[payments] resident booking cancel failed", {
      bookingId,
      error: err instanceof Error ? err.message : "unknown",
    });
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "We couldn't cancel this reservation. Please try again.",
    };
  }
}

export interface FeedbackActionState {
  status: "idle" | "ok" | "error";
  anonymous?: boolean;
  ratingError?: string;
  messageError?: string;
  error?: string;
  seq: number;
}

export async function sendFeedback(
  prevState: FeedbackActionState,
  formData: FormData
): Promise<FeedbackActionState> {
  const seq = prevState.seq + 1;
  const session = await getSession();
  if (!session) {
    return { status: "error", error: "Please sign in again to continue.", seq };
  }

  const rating = Number(formData.get("rating") ?? 0);
  const topic = String(formData.get("topic") ?? "Other").trim();
  const message = String(formData.get("message") ?? "").trim();
  const anonymous = formData.get("anonymous") === "on";

  const ratingError =
    !Number.isInteger(rating) || rating < 1 || rating > 5
      ? "Choose a rating from 1 to 5."
      : undefined;
  const messageError =
    !message
      ? "Write a short message."
      : message.length > portalDemoData.feedback.maxLength
        ? `Keep your message under ${portalDemoData.feedback.maxLength} characters.`
        : undefined;

  if (ratingError || messageError) {
    return {
      status: "error",
      ratingError,
      messageError,
      seq,
    };
  }

  const repo = getPortalRepository();
  await repo.addFeedback({
    id: crypto.randomUUID(),
    ...(anonymous ? {} : { residentId: portalDemoData.primaryResident.id }),
    rating,
    topic,
    message,
    anonymous,
    createdAtIso: new Date().toISOString(),
  });

  await getNotificationService().send(
    portalDemoData.buildingTeam.email,
    `Resident feedback · ${topic} (${rating}/5)`,
    anonymous ? "[Anonymous] " + message : message
  );

  return { status: "ok", anonymous, seq };
}
