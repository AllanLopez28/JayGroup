"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { blockedFor, bookingConflicts } from "@/lib/admin/selectors";
import { formatDateNY, formatHour24, formatMoneyCents } from "@/lib/clock";
import { loungeAgreementData } from "@/lib/data/lounge-agreement";
import { portalUiContent } from "@/lib/data/portal-demo";
import { bookingOptions, describeGuests, fitsHours, guestQuote, guideBookingStarted, hasBookingNotice } from "@/lib/portal/guide-bookings";
import { cancelBookingByResident } from "@/lib/payments/actions";
import { getPaymentGateway } from "@/lib/payments/gateway";
import { priceBooking, priceExtraKey } from "@/lib/payments/pricing";
import { checkCheckoutRateLimit } from "@/lib/payments/rate-limit";
import { getPaymentRepository } from "@/lib/payments/repository";
import type { PaymentRecord } from "@/lib/payments/types";
import { requireResident, type ResidentActionContext } from "@/lib/portal/context";
import { allocateRef } from "@/lib/portal/refs";
import { getPortalRepository } from "@/lib/portal/repository";
import { getNotificationService } from "@/lib/renewals";

const GENERIC_CHECKOUT_ERROR =
  "We couldn't start the payment. Please try again.";
const RATE_LIMIT_ERROR =
  "Too many checkout attempts. Please wait a few minutes and try again.";
const SESSION_REUSE_BUFFER_MS = 60 * 1000;

function checkoutIdentity(ctx: ResidentActionContext) {
  return {
    residentId: ctx.residentRef,
    customerEmail: ctx.email ?? undefined,
    unitLabel: ctx.unitLabel,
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
  const auth = await requireResident();
  if (!auth.ok) {
    return { status: "error", error: auth.error, seq };
  }
  const ctx = auth.ctx;
  const { residentId, customerEmail, unitLabel } = checkoutIdentity(ctx);

  const keyTypeId = String(formData.get("keyType") ?? "");
  const qty = Number(formData.get("quantity") ?? 0);
  const reason = String(formData.get("reason") ?? "").trim();

  const keyType = ctx.catalog.keys.types.find((k) => k.id === keyTypeId);
  if (!keyType) {
    return { status: "error", error: "Please choose a valid key type.", seq };
  }

  if (
    !Number.isInteger(qty) ||
    qty < ctx.catalog.keys.minQty ||
    qty > ctx.catalog.keys.maxQty
  ) {
    return {
      status: "error",
      error: `Choose between ${ctx.catalog.keys.minQty} and ${ctx.catalog.keys.maxQty} keys.`,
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

  const pricing = priceExtraKey(keyTypeId, qty, ctx.catalog);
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
      if (existingPayment && existingPayment.amountCents === pricing.totalCents && isCheckoutReusable(existingPayment)) {
        redirect(existingPayment.checkoutUrl!);
      }
    }
  }

  const rate = checkCheckoutRateLimit(residentId);
  if (!rate.allowed) {
    return { status: "error", error: RATE_LIMIT_ERROR, seq };
  }

  const requestId = await allocateRef("KR");
  const paymentId = await allocateRef("PAY");
  const nowIso = ctx.now.toISOString();
  const title = `${qty} × ${keyType.label}`;
  const meta = `Sent ${formatDateNY(ctx.today)} · ${formatMoneyCents(pricing.totalCents, true)} payment pending`;

  await portalRepo.addRequest({
    id: requestId,
    kind: "key",
    residentId,
    buildingId: ctx.buildingRef,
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
      error: err instanceof Error ? err.name : "unknown",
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
  const auth = await requireResident();
  if (!auth.ok) {
    return { status: "error", error: auth.error, seq };
  }
  const ctx = auth.ctx;
  const { residentId, customerEmail, unitLabel } = checkoutIdentity(ctx);

  const spaceId = String(formData.get("spaceId") ?? "");
  const dateIso = String(formData.get("date") ?? "");
  const guestInput = String(formData.get("guests") ?? "");
  const duration = Number(formData.get("duration") ?? 0);
  const startHour = Number(formData.get("startHour") ?? NaN);
  const agreedToTerms = formData.get("agreedToTerms") === "true";

  const space = ctx.catalog.spaces.find((s) => s.id === spaceId);
  if (!space) {
    return { status: "error", error: "Selected space is not available.", seq };
  }

  const today = ctx.today;
  if (
    !ISO_DATE_RE.test(dateIso) ||
    dateIso < today ||
    !Number.isFinite(Date.parse(dateIso)) ||
    new Date(dateIso).toISOString().slice(0, 10) !== dateIso
  ) {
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

  const options = bookingOptions(space);
  if (!options.durations.includes(duration) || duration < (space.pricing?.minHours ?? 1)) {
    return { status: "error", error: "Choose a valid duration.", seq };
  }

  const validStarts = options.startHours;
  if (
    !Number.isInteger(startHour) ||
    !validStarts.includes(startHour) ||
    !fitsHours(space, startHour, duration)
  ) {
    return {
      status: "error",
      fieldError: "start",
      error: "Choose an available start time.",
      seq,
    };
  }

  if (options.guided && !hasBookingNotice(space, dateIso, startHour, ctx.now)) {
    return {
      status: "error",
      fieldError: "date",
      error: options.elevator
        ? "Reserve the elevator at least 48 hours in advance."
        : "Choose a future time.",
      seq,
    };
  }
  if (options.guided) {
    const slot = { buildingId: ctx.buildingRef, spaceId, dateIso, startHour, durationHours: duration };
    if (blockedFor(ctx.state, slot) || bookingConflicts(ctx.state, slot).length) {
      return { status: "error", error: "This time is unavailable. Choose another date or time.", seq };
    }
  }
  const guestCount = Number(guestInput);
  const validGuests: readonly string[] = portalUiContent.spaces.guestRanges;
  if (
    space.guestFee
      ? !/^\d+$/.test(guestInput) || !guestQuote(space, guestCount)
      : !options.elevator && !validGuests.includes(guestInput)
  ) {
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

  const guests = describeGuests(space, space.guestFee ? String(guestCount) : guestInput);
  const pricing =
    space.pricing || space.guestFee
      ? priceBooking(space.id, duration, ctx.catalog, { dateIso, startHour, guestCount })
      : null;
  const timeRange = `${formatHour24(startHour)}–${formatHour24(startHour + duration)}`;
  const shortDate = formatDateNY(dateIso, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  const title = `${space.name} · ${shortDate} · ${timeRange}`;
  const acceptedAtIso = ctx.now.toISOString();
  const portalRepo = getPortalRepository();

  // Free spaces: bypass Stripe and keep the existing reservation request flow.
  if (!pricing || pricing.totalCents === 0) {
    const meta = `Requested ${formatDateNY(today)} · ${guests}`;
    await portalRepo.addRequest({
      id: await allocateRef("BK"),
      kind: "booking",
      residentId,
      buildingId: ctx.buildingRef,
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
      ctx.teamEmail,
      `Space reservation request · ${space.name}`,
      `${title} (${guests})`
    );

    revalidatePortalPaths();
    return { status: "ok", summaryTitle: title, seq };
  }

  // Guest passes use the same approval hold as rentals, without lounge-specific fees or terms.
  const terms = space.pricing;
  const paymentRepo = getPaymentRepository();

  const rate = checkCheckoutRateLimit(residentId);
  if (!rate.allowed) {
    return { status: "error", error: RATE_LIMIT_ERROR, seq };
  }

  const requestId = await allocateRef("BK");
  const paymentId = await allocateRef("PAY");
  const meta = `Requested ${formatDateNY(today)} · ${guests} · ${formatMoneyCents(pricing.totalCents)}`;

  await portalRepo.addRequest({
    id: requestId,
    kind: "booking",
    residentId,
    buildingId: ctx.buildingRef,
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
    ...(terms ? { agreementVersion: loungeAgreementData.version, agreementAcceptedAtIso: acceptedAtIso } : {}),
    // Price and cancellation terms in force today, copied into the booking.
    quote: {
      pricingVersion: terms?.version ?? 1,
      hourlyRateCents: terms?.hourlyRateCents ?? 0,
      hours: duration,
      rentalCents: pricing.rentalCents,
      cleaningCents: pricing.cleaningCents,
      totalCents: pricing.totalCents,
      lateCancellationFeeCents: terms?.lateCancellationFeeCents ?? 0,
      freeCancellationDays: terms?.freeCancellationDays ?? 0,
    },
    audit: [
      {
        at: acceptedAtIso,
        type: "booking.created_pending_hold",
        actor: `resident:${residentId}`,
        note: terms ? `Agreement ${loungeAgreementData.version} accepted` : "Guest terms accepted",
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
      error: err instanceof Error ? err.name : "unknown",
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
  const auth = await requireResident();
  if (!auth.ok) {
    return { error: auth.error };
  }
  const { residentId, customerEmail } = checkoutIdentity(auth.ctx);
  if (typeof requestId !== "string" || requestId.length > 40) {
    return { error: "Request not found." };
  }
  const portalRepo = getPortalRepository();
  const paymentRepo = getPaymentRepository();

  const reqRecord = await portalRepo.getRequest(requestId);
  if (!reqRecord || reqRecord.residentId !== residentId) {
    return { error: "Request not found." };
  }

  if (guideBookingStarted(reqRecord, auth.ctx.now)) {
    return { error: "This reservation has already started." };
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
      error: err instanceof Error ? err.name : "unknown",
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
  const auth = await requireResident();
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }
  if (typeof bookingId !== "string" || bookingId.length > 40) {
    return { ok: false, error: "Booking not found." };
  }
  const residentId = auth.ctx.residentRef;
  try {
    const result = await cancelBookingByResident(bookingId, residentId, auth.ctx.now);
    revalidatePortalPaths();
    return {
      ok: true,
      refundCents: result.refundCents,
      retainedFeeCents: result.retainedFeeCents,
    };
  } catch (err) {
    console.error("[payments] resident booking cancel failed", {
      bookingId,
      error: err instanceof Error ? err.name : "unknown",
    });
    const known = err instanceof Error && /^(Booking not found|This reservation is already closed|This reservation has already started|You do not have permission)/.test(err.message);
    return {
      ok: false,
      error: known ? (err as Error).message : "We couldn't cancel this reservation. Please try again.",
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
  const auth = await requireResident();
  if (!auth.ok) {
    return { status: "error", error: auth.error, seq };
  }
  const ctx = auth.ctx;

  const rating = Number(formData.get("rating") ?? 0);
  const rawTopic = String(formData.get("topic") ?? "Other").trim();
  const topics: readonly string[] = portalUiContent.feedback.topics;
  const topic = topics.includes(rawTopic) ? rawTopic : "Other";
  const message = String(formData.get("message") ?? "").trim();
  const anonymous = formData.get("anonymous") === "on";

  const ratingError =
    !Number.isInteger(rating) || rating < 1 || rating > 5
      ? "Choose a rating from 1 to 5."
      : undefined;
  const messageError =
    !message
      ? "Write a short message."
      : message.length > portalUiContent.feedback.maxLength
        ? `Keep your message under ${portalUiContent.feedback.maxLength} characters.`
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
    id: await allocateRef("FB"),
    buildingId: ctx.buildingRef,
    ...(anonymous ? {} : { residentId: ctx.residentRef }),
    rating,
    topic,
    message,
    anonymous,
    createdAtIso: ctx.now.toISOString(),
  });

  await getNotificationService().send(
    ctx.teamEmail,
    `Resident feedback · ${topic} (${rating}/5)`,
    anonymous ? "[Anonymous] " + message : message
  );

  return { status: "ok", anonymous, seq };
}

/** Marks announcements read for the signed-in resident (only ones they can see). */
export async function markAnnouncementsReadAction(ids: unknown): Promise<{ ok: boolean }> {
  const auth = await requireResident();
  if (!auth.ok) return { ok: false };
  if (!Array.isArray(ids) || ids.length > 50 || !ids.every((x) => typeof x === "string" && x.length <= 40)) {
    return { ok: false };
  }
  const { markAnnouncementsRead } = await import("@/lib/portal/announcements");
  await markAnnouncementsRead(auth.ctx, ids as string[]);
  revalidatePath("/resident-portal/dashboard", "layout");
  return { ok: true };
}
