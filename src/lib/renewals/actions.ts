"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth/session";
import { formatMoneyCents } from "@/lib/clock";
import { portalDemoData } from "@/lib/data/portal-demo";
import { RENEWAL_DEMO_CONSTANTS } from "@/lib/data/renewals-demo";
import {
  getFileStorage,
  getNotificationService,
  getRenewalRepository,
} from "@/lib/renewals";
import {
  ALLOWED_UPLOAD_MIME_TYPES,
  MAX_UPLOAD_FILES,
  MAX_UPLOAD_FILE_BYTES,
  availableVisitDates,
  availableVisitSlots,
  getActiveOption,
  validateFileMagicBytes,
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

const LEASE_ID = portalDemoData.leaseId;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function requireResidentOffer(): Promise<{
  actor: string;
  offer: RenewalOffer;
}> {
  const session = await getSession();
  if (!session) {
    throw new Error("UNAUTHORIZED");
  }
  const repo = getRenewalRepository();
  const offer = await repo.getOffer(LEASE_ID);
  return { actor: `resident:${session.email}`, offer };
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
    console.error("[renewals:acceptOffer]", err);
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
    console.error("[renewals:chooseSigningMethod]", err);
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
    console.error("[renewals:changeSigningMethod]", err);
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
      RENEWAL_DEMO_CONSTANTS.defaultVisitDateStartIso,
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
    console.error("[renewals:requestVisit]", err);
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
    console.error("[renewals:cancelVisit]", err);
    return {
      ok: false,
      error: "We couldn't cancel your visit right now.",
    };
  }
}

export async function uploadSignedLease(
  formData: FormData
): Promise<RenewalActionResult> {
  try {
    const { actor, offer } = await requireResidentOffer();
    const confirmed = formData.get("confirmAll") === "on";
    if (!confirmed) {
      return { ok: false, error: "Please confirm every resident signed." };
    }

    const entries = formData
      .getAll("files")
      .filter((entry): entry is File => entry instanceof File && entry.size > 0);

    if (entries.length === 0) {
      return { ok: false, error: "Add your signed pages first." };
    }

    if (entries.length > MAX_UPLOAD_FILES) {
      return { ok: false, error: `You can add up to ${MAX_UPLOAD_FILES} files.` };
    }

    const storage = getFileStorage();
    const uploadedMeta: UploadedFileMeta[] = [];

    for (const file of entries) {
      if (!ALLOWED_UPLOAD_MIME_TYPES.has(file.type)) {
        return { ok: false, error: `${file.name}: use PDF, JPG or PNG.` };
      }
      if (file.size > MAX_UPLOAD_FILE_BYTES) {
        return {
          ok: false,
          error: `${file.name} is over 10 MB. Try compressing it.`,
        };
      }
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (!validateFileMagicBytes(bytes, file.type)) {
        return {
          ok: false,
          error: `${file.name}: file format could not be verified. Use a valid PDF, JPG or PNG.`,
        };
      }
      const fileId = crypto.randomUUID();
      await storage.put(fileId, file.name, file.type, bytes);
      uploadedMeta.push({
        id: fileId,
        name: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
      });
    }

    const { offer: next, audit } = uploadLeaseTransition(
      offer,
      uploadedMeta,
      actor
    );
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
    console.error("[renewals:uploadSignedLease]", err);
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
    console.error("[renewals:reportEmailNotReceived]", err);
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
    console.error("[renewals:requestEmailCorrection]", err);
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
    console.error("[renewals:requestSignerReminder]", err);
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
    await getNotificationService().send(
      offer.manager.email,
      `Renewal question (${topic}) · ${offer.ref}`,
      trimmed
    );
    return {
      ok: true,
      toast: `Message sent to ${offer.manager.name}. Expect a reply within 1 business day.`,
    };
  } catch (err) {
    console.error("[renewals:askManager]", err);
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
    console.error("[renewals:declineRenewal]", err);
    return {
      ok: false,
      error: "We couldn't record your response right now. Please try again.",
    };
  }
}
