"use server";

import { revalidatePath } from "next/cache";
import { getWritableSession } from "@/lib/auth/session";
import { logError } from "@/lib/log";
import { formatMoneyCents } from "@/lib/clock";
import { addDays } from "@/lib/admin/time";
import { getNow, getToday } from "@/lib/demo-clock";
import { getDataMode } from "@/lib/env";
import { finalizeUpload, grantUpload } from "@/lib/storage/uploads";
import {
  getNotificationService,
  getRenewalRepository,
} from "@/lib/renewals";
import {
  MAX_UPLOAD_FILES,
  availableVisitDates,
  availableVisitSlots,
  getActiveOption,
} from "@/lib/renewals/rules";
import {
  acceptOfferTransition,
  cancelVisitTransition,
  changeMethodTransition,
  chooseMethodTransition,
  declineOfferTransition,
  requestVisitTransition,
  uploadLeaseTransition,
} from "@/lib/renewals/state";
import type {
  RenewalBanner,
  RenewalOffer,
  SigningMethod,
  UploadedFileMeta,
} from "@/lib/renewals/types";

export interface RenewalActionResult {
  ok: boolean;
  banner?: RenewalBanner;
  toast?: string;
  error?: string;
  redirectStep?: string | null;
}

/** Message safe to show (session expired, read-only staff preview). */
class ResidentActionError extends Error {}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function requireResidentOffer(): Promise<{
  actor: string;
  offer: RenewalOffer;
}> {
  const res = await getWritableSession();
  if (!res.ok) {
    throw new ResidentActionError(res.error);
  }
  const repo = getRenewalRepository();
  // The lease always comes from the signed session, never from the client.
  const offer = await repo.getOffer(res.session.leaseId);
  if (offer.stage === "not_due" && !offer.options.length) {
    throw new ResidentActionError("There is no renewal offer for your lease yet.");
  }
  return { actor: `resident:${res.session.residentId}`, offer };
}

function revalidatePortalRenewal() {
  revalidatePath("/resident-portal/dashboard");
  revalidatePath("/resident-portal/dashboard/renewal");
  revalidatePath("/resident-portal/dashboard/documents");
}

export async function markOfferViewed(): Promise<void> {
  try {
    const { offer } = await requireResidentOffer();
    if (!offer.viewedAtIso && offer.stage === "offer") {
      await getRenewalRepository().saveOfferDirect({
        ...offer,
        viewedAtIso: new Date().toISOString(),
      });
    }
  } catch {
    // Non-blocking audit stamp
  }
}

export async function acceptOffer(
  termMonths: 12 | 24
): Promise<RenewalActionResult> {
  try {
    const { actor, offer } = await requireResidentOffer();
    if (termMonths !== 12 && termMonths !== 24) {
      return { ok: false, error: "Choose 12 or 24 months to continue." };
    }
    const { offer: next, audit } = acceptOfferTransition(offer, termMonths, actor);
    await getRenewalRepository().saveOfferWithAudit(next, audit);
    const opt = getActiveOption(next);
    await getNotificationService().send(
      next.manager.email,
      `Renewal offer accepted · ${next.ref}`,
      `${opt.termMonths} months at ${formatMoneyCents(opt.monthlyRentCents)}/month`
    );
    revalidatePortalRenewal();
    return {
      ok: true,
      redirectStep: null,
      banner: {
        kind: "ok",
        title: `Offer accepted: ${opt.termMonths} months at ${formatMoneyCents(opt.monthlyRentCents)}/month`,
        detail: `${next.manager.name} has been notified. Your rent and term are reserved.`,
      },
    };
  } catch (err) {
    if (err instanceof ResidentActionError) return { ok: false, error: err.message };
    logError("renewals:acceptOffer", err);
    return {
      ok: false,
      error: "We couldn't accept this offer right now. Please try again.",
    };
  }
}

export async function chooseSigningMethod(
  method: SigningMethod
): Promise<RenewalActionResult> {
  try {
    const { actor, offer } = await requireResidentOffer();
    if (method !== "esign" && method !== "visit" && method !== "upload") {
      return { ok: false, error: "Choose how you'd like to sign." };
    }
    const { offer: next, audit } = chooseMethodTransition(offer, method, actor);
    await getRenewalRepository().saveOfferWithAudit(next, audit);
    await getNotificationService().send(
      next.manager.email,
      `Signing method selected (${method}) · ${next.ref}`,
      `Resident chose ${method}`
    );
    revalidatePortalRenewal();
    if (method === "esign") {
      return {
        ok: true,
        redirectStep: null,
        banner: {
          kind: "ok",
          title: "Request sent",
          detail: "We've asked our team to prepare your lease in Dropbox Sign.",
        },
      };
    }
    if (method === "visit") {
      return { ok: true, redirectStep: "visit_pick" };
    }
    return { ok: true, redirectStep: null };
  } catch (err) {
    if (err instanceof ResidentActionError) return { ok: false, error: err.message };
    logError("renewals:chooseSigningMethod", err);
    return {
      ok: false,
      error: "We couldn't update your signing method. Please try again.",
    };
  }
}

export async function changeSigningMethod(): Promise<RenewalActionResult> {
  try {
    const { actor, offer } = await requireResidentOffer();
    const { offer: next, audit } = changeMethodTransition(offer, actor);
    await getRenewalRepository().saveOfferWithAudit(next, audit);
    await getNotificationService().send(
      next.manager.email,
      `Signing method reset · ${next.ref}`,
      "Resident cancelled the previous signing request to pick another method."
    );
    revalidatePortalRenewal();
    return {
      ok: true,
      redirectStep: null,
      banner: {
        kind: "info",
        title: "Previous request cancelled",
        detail: "Choose a new way to sign.",
      },
    };
  } catch (err) {
    if (err instanceof ResidentActionError) return { ok: false, error: err.message };
    logError("renewals:changeSigningMethod", err);
    return {
      ok: false,
      error: "We couldn't change your signing method right now.",
    };
  }
}

export async function requestVisit(
  formData: FormData
): Promise<RenewalActionResult> {
  try {
    const { actor, offer } = await requireResidentOffer();
    const dateIso = String(formData.get("date") ?? "");
    const windowStart = String(formData.get("win") ?? "");
    const phone = String(formData.get("phone") ?? "").trim();
    const language = String(formData.get("language") ?? "English").trim();
    const notes = String(formData.get("notes") ?? "").trim();
    const attendeeIds = formData
      .getAll("att")
      .map((v) => String(v))
      .filter((id) => offer.residents.some((r) => r.id === id));

    const validDates = availableVisitDates(
      addDays(await getToday(), 1),
      offer.signByIso
    );
    if (!validDates.some((d) => d.iso === dateIso)) {
      return { ok: false, error: "Choose an available day." };
    }

    const slots = availableVisitSlots(dateIso);
    const chosenSlot = slots.find((s) => s.start === windowStart && !s.disabled);
    if (!chosenSlot) {
      return { ok: false, error: "Choose an available time window." };
    }

    if (phone.replace(/\D/g, "").length < 10) {
      return { ok: false, error: "Enter a 10-digit phone number." };
    }

    if (attendeeIds.length === 0) {
      return {
        ok: false,
        error: "At least one resident needs to be there.",
      };
    }

    if (notes.length > 500) {
      return { ok: false, error: "Notes must be 500 characters or fewer." };
    }

    const { offer: next, audit } = requestVisitTransition(
      offer,
      {
        dateIso,
        windowStart: chosenSlot.start,
        windowLabel: chosenSlot.label,
        phone,
        language: language === "Español" ? "Español" : "English",
        attendeeIds,
        notes,
      },
      actor
    );

    await getRenewalRepository().saveOfferWithAudit(next, audit);
    await getNotificationService().send(
      next.manager.email,
      `Signing visit requested · ${next.ref}`,
      `${dateIso} (${chosenSlot.label}) · ${phone}`
    );
    revalidatePortalRenewal();

    return {
      ok: true,
      redirectStep: null,
      banner: {
        kind: "ok",
        title: "Visit requested",
        detail: `${next.manager.name} has been notified and will confirm by email.`,
      },
    };
  } catch (err) {
    if (err instanceof ResidentActionError) return { ok: false, error: err.message };
    logError("renewals:requestVisit", err);
    return {
      ok: false,
      error: "We couldn't schedule your visit right now. Please try again.",
    };
  }
}

export async function cancelVisit(): Promise<RenewalActionResult> {
  try {
    const { actor, offer } = await requireResidentOffer();
    const { offer: next, audit } = cancelVisitTransition(offer, actor);
    await getRenewalRepository().saveOfferWithAudit(next, audit);
    await getNotificationService().send(
      next.manager.email,
      `Signing visit cancelled · ${next.ref}`,
      "Resident cancelled the signing visit."
    );
    revalidatePortalRenewal();
    return {
      ok: true,
      redirectStep: null,
      banner: {
        kind: "info",
        title: "Visit cancelled",
        detail: "Choose another way to sign, or schedule a new visit.",
      },
    };
  } catch (err) {
    if (err instanceof ResidentActionError) return { ok: false, error: err.message };
    logError("renewals:cancelVisit", err);
    return {
      ok: false,
      error: "We couldn't cancel your visit right now.",
    };
  }
}

export interface RenewalUploadRequest {
  mime: string;
  size: number;
}

export type RenewalUploadGrants =
  | { ok: true; grants: { key: string; token: string; bucket: string; ticket: string }[] }
  | { ok: false; error: string };

/** Step 1: one signed upload per file. The browser sends the bytes straight to the private bucket. */
export async function requestRenewalUploads(files: RenewalUploadRequest[]): Promise<RenewalUploadGrants> {
  try {
    const { actor } = await requireResidentOffer();
    if (!Array.isArray(files) || files.length === 0) return { ok: false, error: "Add your signed pages first." };
    if (files.length > MAX_UPLOAD_FILES) return { ok: false, error: `You can add up to ${MAX_UPLOAD_FILES} files.` };
    const grants = [];
    for (const file of files) {
      const grant = await grantUpload("renewals", String(file?.mime ?? ""), Number(file?.size), actor);
      if ("error" in grant) return { ok: false, error: grant.error };
      grants.push(grant);
    }
    return { ok: true, grants };
  } catch (err) {
    if (err instanceof ResidentActionError) return { ok: false, error: err.message };
    logError("renewals:requestUploads", err);
    return { ok: false, error: "We couldn't start the upload right now. Please try again." };
  }
}

export interface SignedLeaseSubmission {
  confirmAll: boolean;
  files: { ticket: string; name: string }[];
}

function cleanFileName(name: unknown): string {
  const text = typeof name === "string" ? name : "";
  // Display metadata only; the storage key never uses it.
  return text.replace(/[\x00-\x1f\x7f]/g, "").trim().slice(0, 120) || "signed-lease";
}

/** Step 2: verifies each uploaded object (size, signature) and records the upload. */
export async function uploadSignedLease(input: SignedLeaseSubmission): Promise<RenewalActionResult> {
  try {
    const { actor, offer } = await requireResidentOffer();
    if (input?.confirmAll !== true) {
      return { ok: false, error: "Please confirm every resident signed." };
    }
    const files = Array.isArray(input.files) ? input.files : [];
    if (files.length === 0) {
      return { ok: false, error: "Add your signed pages first." };
    }
    if (files.length > MAX_UPLOAD_FILES) {
      return { ok: false, error: `You can add up to ${MAX_UPLOAD_FILES} files.` };
    }

    const uploadedMeta: UploadedFileMeta[] = [];
    for (const file of files) {
      const done = await finalizeUpload(file?.ticket, actor, "renewals");
      const name = cleanFileName(file?.name);
      if ("error" in done) return { ok: false, error: `${name}: ${done.error}` };
      uploadedMeta.push({
        id: crypto.randomUUID(),
        name,
        mimeType: done.mime,
        sizeBytes: done.bytes,
        storageKey: done.key,
      });
    }

    const { offer: next, audit } = uploadLeaseTransition(offer, uploadedMeta, actor);
    await getRenewalRepository().saveOfferWithAudit(next, audit);
    await getNotificationService().send(
      next.manager.email,
      `Signed lease uploaded · ${next.ref}`,
      `${uploadedMeta.length} file(s) uploaded for review.`
    );
    revalidatePortalRenewal();

    return {
      ok: true,
      redirectStep: null,
      banner: {
        kind: "ok",
        title: "Received, thank you",
        detail: "We'll email you once your lease is reviewed.",
      },
    };
  } catch (err) {
    if (err instanceof ResidentActionError) return { ok: false, error: err.message };
    logError("renewals:uploadSignedLease", err);
    return {
      ok: false,
      error: "We couldn't upload your files right now. Please try again.",
    };
  }
}

export async function reportEmailNotReceived(): Promise<RenewalActionResult> {
  try {
    const { offer } = await requireResidentOffer();
    await getNotificationService().send(
      offer.manager.email,
      `Dropbox Sign email issue · ${offer.ref}`,
      "Resident reported not receiving the signing email or an expired link."
    );
    return {
      ok: true,
      toast: "Thanks. Our team will check and resend your signing email.",
    };
  } catch (err) {
    if (err instanceof ResidentActionError) return { ok: false, error: err.message };
    logError("renewals:reportEmailNotReceived", err);
    return { ok: false, error: "We couldn't send your request right now." };
  }
}

export async function requestEmailCorrection(
  newEmail: string
): Promise<RenewalActionResult> {
  try {
    const { offer } = await requireResidentOffer();
    const cleaned = newEmail.trim();
    if (!EMAIL_RE.test(cleaned) || cleaned.length > 254) {
      return {
        ok: false,
        error: "Enter a valid email address, like name@email.com.",
      };
    }
    await getNotificationService().send(
      offer.manager.email,
      `Email correction requested · ${offer.ref}`,
      `Requested recipient email: ${cleaned}`
    );
    return {
      ok: true,
      toast: "Thanks. Our team will update the recipient and resend.",
    };
  } catch (err) {
    if (err instanceof ResidentActionError) return { ok: false, error: err.message };
    logError("renewals:requestEmailCorrection", err);
    return { ok: false, error: "We couldn't send your update right now." };
  }
}

export async function requestSignerReminder(
  residentId: string
): Promise<RenewalActionResult> {
  try {
    const { offer } = await requireResidentOffer();
    const signer = offer.signing.signers.find((s) => s.residentId === residentId);
    if (!signer) {
      return { ok: false, error: "Signer not found." };
    }
    const updatedSigners = offer.signing.signers.map((s) =>
      s.residentId === residentId ? { ...s, reminderSent: true } : s
    );
    await getRenewalRepository().saveOfferDirect({
      ...offer,
      signing: { ...offer.signing, signers: updatedSigners },
    });
    await getNotificationService().send(
      offer.manager.email,
      `Signer reminder requested · ${offer.ref}`,
      `Resend Dropbox Sign reminder to ${signer.name}.`
    );
    revalidatePortalRenewal();
    return {
      ok: true,
      toast: `Reminder requested for ${signer.name}. We'll resend it from Dropbox Sign.`,
    };
  } catch (err) {
    if (err instanceof ResidentActionError) return { ok: false, error: err.message };
    logError("renewals:requestSignerReminder", err);
    return { ok: false, error: "We couldn't send the reminder right now." };
  }
}

export async function askManager(
  topic: string,
  message: string
): Promise<RenewalActionResult> {
  try {
    const { offer } = await requireResidentOffer();
    const trimmed = message.trim();
    if (!trimmed) {
      return { ok: false, error: "Write a message before sending." };
    }
    if (trimmed.length > 1000) {
      return {
        ok: false,
        error: "Keep your message under 1000 characters.",
      };
    }
    const cleanTopic = String(topic ?? "").trim().slice(0, 60) || "Other";
    if (getDataMode() === "db") {
      const session = (await getWritableSession()) as { ok: true; session: { fullName: string; leaseId: string } };
      const { addRenewalQuestion } = await import("@/lib/renewals/db");
      await addRenewalQuestion(session.session.leaseId, session.session.fullName, `[${cleanTopic}] ${trimmed}`, await getNow());
    }
    await getNotificationService().send(
      offer.manager.email,
      `Renewal question (${cleanTopic}) · ${offer.ref}`,
      trimmed
    );
    return {
      ok: true,
      toast: `Message sent to ${offer.manager.name}. Expect a reply within 1 business day.`,
    };
  } catch (err) {
    if (err instanceof ResidentActionError) return { ok: false, error: err.message };
    logError("renewals:askManager", err);
    return { ok: false, error: "We couldn't send your message right now." };
  }
}

export async function declineRenewal(
  reason: string
): Promise<RenewalActionResult> {
  try {
    const { actor, offer } = await requireResidentOffer();
    const cleanReason = reason.trim().slice(0, 200) || null;
    const { offer: next, audit } = declineOfferTransition(
      offer,
      cleanReason,
      actor
    );
    await getRenewalRepository().saveOfferWithAudit(next, audit);
    await getNotificationService().send(
      next.manager.email,
      `Renewal declined · ${next.ref}`,
      cleanReason ? `Reason: ${cleanReason}` : "No reason provided."
    );
    revalidatePortalRenewal();
    return { ok: true, redirectStep: null };
  } catch (err) {
    if (err instanceof ResidentActionError) return { ok: false, error: err.message };
    logError("renewals:declineRenewal", err);
    return {
      ok: false,
      error: "We couldn't record your response right now. Please try again.",
    };
  }
}
