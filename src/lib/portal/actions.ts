"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth/session";
import {
  formatDateNY,
  formatHour24,
  formatMoneyCents,
  todayIso,
} from "@/lib/clock";
import { loungeAgreementData } from "@/lib/data/lounge-agreement";
import { portalDemoData } from "@/lib/data/portal-demo";
import { getPortalRepository } from "@/lib/portal/repository";
import { getNotificationService } from "@/lib/renewals";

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

  const totalCents = qty * portalDemoData.keys.feePerKeyCents;
  const title = `${qty} × ${keyType.label}`;
  const today = todayIso("portal");
  const meta = `Sent ${formatDateNY(today)} · ${formatMoneyCents(totalCents, true)} added to your next statement`;

  const repo = getPortalRepository();
  await repo.addRequest({
    id: crypto.randomUUID(),
    kind: "key",
    title,
    meta,
    status: "Requested",
    feeCents: totalCents,
    createdAtIso: new Date().toISOString(),
  });

  await getNotificationService().send(
    portalDemoData.buildingTeam.email,
    `Extra key request · ${portalDemoData.building.unit}`,
    `${title} (${formatMoneyCents(totalCents, true)})${reason ? ` — ${reason}` : ""}`
  );

  revalidatePath("/resident-portal/dashboard");
  revalidatePath("/resident-portal/dashboard/extra-key");
  revalidatePath("/resident-portal/dashboard/payments");

  return { status: "ok", requestTitle: title, seq };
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

  const totalCents = space.pricing
    ? duration * space.pricing.hourlyRateCents + space.pricing.cleaningFeeCents
    : undefined;

  const timeRange = `${formatHour24(startHour)}–${formatHour24(startHour + duration)}`;
  const shortDate = formatDateNY(dateIso, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  const title = `${space.name} · ${shortDate} · ${timeRange}`;
  const meta = `Requested ${formatDateNY(today)} · ${guests}${
    totalCents !== undefined ? ` · est. ${formatMoneyCents(totalCents)}` : ""
  }`;
  const acceptedAtIso = new Date().toISOString();

  const repo = getPortalRepository();
  await repo.addRequest({
    id: crypto.randomUUID(),
    kind: "booking",
    title,
    meta,
    status: "Requested",
    ...(totalCents !== undefined ? { feeCents: totalCents } : {}),
    createdAtIso: acceptedAtIso,
    ...(space.pricing
      ? {
          agreementVersion: loungeAgreementData.version,
          agreementAcceptedAtIso: acceptedAtIso,
        }
      : {}),
  });

  await getNotificationService().send(
    portalDemoData.buildingTeam.email,
    `Space reservation request · ${space.name}`,
    `${title} (${guests})`
  );

  revalidatePath("/resident-portal/dashboard");
  revalidatePath("/resident-portal/dashboard/amenities");

  return { status: "ok", summaryTitle: title, seq };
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
