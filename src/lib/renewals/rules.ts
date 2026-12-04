import { formatDateNY, formatMoneyCents, isoToNoonUtc } from "@/lib/clock";
import { RENEWAL_DEMO_CONSTANTS } from "@/lib/data/renewals-demo";
import type {
  RenewalOffer,
  RenewalOption,
  RenewalStatusSummary,
  RenewalView,
  VisitWindowOption,
} from "@/lib/renewals/types";

export const ALLOWED_UPLOAD_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
]);

export const MAX_UPLOAD_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_UPLOAD_FILES = 10;

export function getActiveOption(offer: RenewalOffer): RenewalOption {
  const targetTerm = offer.acceptedTermMonths ?? offer.selectedTermMonths;
  return (
    offer.options.find((o) => o.termMonths === targetTerm) ?? offer.options[0]
  );
}

export function signedCount(offer: RenewalOffer): number {
  return offer.signing.signers.filter((s) => s.signed).length;
}

export function requiresAction(offer: RenewalOffer): boolean {
  return renewalStatusSummary(offer).needsAttention;
}

export function renewalStatusSummary(
  offer: RenewalOffer,
  activeView?: RenewalView
): RenewalStatusSummary {
  const v: RenewalView = activeView ?? offer.stage;
  const option = getActiveOption(offer);

  if (v === "not_due") {
    return {
      tone: "",
      icon: "clock",
      title: "Your renewal offer arrives soon",
      description: `Expect it around ${offer.estOfferLabel}. We'll email you, and you'll choose your term right here.`,
      ctaLabel: "See how renewal works",
      shortLabel: `Offer arrives ${offer.estOfferLabel}`,
      needsAttention: false,
    };
  }

  if (v === "offer" || v === "review") {
    return {
      tone: "",
      icon: "renew",
      title: "Your renewal offer is ready",
      description: `Choose 12 or 24 months by ${formatDateNY(offer.respondByIso)}.`,
      ctaLabel: v === "offer" ? "Review my offer" : "Finish reviewing",
      shortLabel: `Offer ready · respond by ${formatDateNY(offer.respondByIso, {
        month: "short",
        day: "numeric",
      })}`,
      needsAttention: true,
    };
  }

  if (v === "changes") {
    return {
      tone: "err",
      icon: "warn",
      title: "Action needed on your renewal",
      description: "We need a corrected upload of your signed lease.",
      ctaLabel: "See what to fix",
      shortLabel: "Action needed",
      needsAttention: true,
    };
  }

  if (v === "countersign") {
    return {
      tone: "ok",
      icon: "ok",
      title: "All signatures are in",
      description: `${offer.manager.name} adds the final signature next. We'll email you when it's done.`,
      ctaLabel: "View status",
      shortLabel: "Final signature in progress",
      needsAttention: false,
    };
  }

  if (v === "completed") {
    return {
      tone: "ok",
      icon: "ok",
      title: "Your lease is renewed",
      description: `${option.termMonths} months at ${formatMoneyCents(option.monthlyRentCents)}/month, starting ${option.startLabel}.`,
      ctaLabel: "View renewal",
      shortLabel: `Renewed from ${option.startLabel}`,
      needsAttention: false,
    };
  }

  if (v === "declined") {
    return {
      tone: "",
      icon: "flag",
      title: "You're not renewing",
      description: `Your lease ends ${offer.currentEndLabel}. ${offer.manager.name} will contact you about move-out.`,
      ctaLabel: "View details",
      shortLabel: "Not renewing",
      needsAttention: false,
    };
  }

  const waiting =
    v === "esign_requested" ||
    v === "visit_requested" ||
    v === "upload_review";

  return {
    tone: "",
    icon: "pen",
    title: waiting ? "Your renewal is in progress" : "Sign your renewal",
    description:
      v === "esign_sent"
        ? `${signedCount(offer)} of ${offer.residents.length} residents signed. Please finish by ${formatDateNY(offer.signByIso)}.`
        : waiting
          ? "We'll email you as soon as the next step is ready."
          : `Please sign by ${formatDateNY(offer.signByIso)}.`,
    ctaLabel: "Continue",
    shortLabel: `Sign by ${formatDateNY(offer.signByIso, {
      month: "short",
      day: "numeric",
    })}`,
    needsAttention: !waiting,
  };
}

export interface VisitDateOption {
  iso: string;
  weekdayShort: string;
  monthDay: string;
}

export function availableVisitDates(
  startIso: string = RENEWAL_DEMO_CONSTANTS.defaultVisitDateStartIso,
  signByIso: string = RENEWAL_DEMO_CONSTANTS.signByIso,
  count = 8
): VisitDateOption[] {
  const result: VisitDateOption[] = [];
  const base = isoToNoonUtc(startIso);
  const limit = isoToNoonUtc(signByIso);

  for (let offset = 0; result.length < count && offset < 60; offset++) {
    const d = new Date(base.getTime() + offset * 86_400_000);
    if (d.getTime() >= limit.getTime()) {
      break;
    }
    const dayOfWeek = d.getUTCDay();
    if (dayOfWeek === 0 || dayOfWeek === 6) {
      continue;
    }
    const iso = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(
      2,
      "0"
    )}-${String(d.getUTCDate()).padStart(2, "0")}`;
    result.push({
      iso,
      weekdayShort: formatDateNY(iso, { weekday: "short" }),
      monthDay: formatDateNY(iso, { month: "short", day: "numeric" }),
    });
  }

  return result;
}

export interface VisitSlotAvailability extends VisitWindowOption {
  full: boolean;
  disabled: boolean;
}

export function availableVisitSlots(
  dateIso: string | null | undefined,
  windows: readonly VisitWindowOption[] = RENEWAL_DEMO_CONSTANTS.visitWindows,
  fullMap: Readonly<
    Record<string, readonly string[]>
  > = RENEWAL_DEMO_CONSTANTS.fullVisitSlots
): VisitSlotAvailability[] {
  const fullStarts = dateIso ? (fullMap[dateIso] ?? []) : [];
  return windows.map((w) => {
    const isFull = fullStarts.includes(w.start);
    return {
      ...w,
      full: isFull,
      disabled: !dateIso || isFull,
    };
  });
}

export interface UploadCandidate {
  name: string;
  type: string;
  size: number;
}

export function validateUploadFiles(
  existingCount: number,
  candidates: readonly UploadCandidate[]
): { accepted: UploadCandidate[]; errors: string[] } {
  const accepted: UploadCandidate[] = [];
  const errors: string[] = [];
  let runningCount = existingCount;

  for (const file of candidates) {
    if (!ALLOWED_UPLOAD_MIME_TYPES.has(file.type)) {
      errors.push(`${file.name}: use PDF, JPG or PNG.`);
    } else if (file.size > MAX_UPLOAD_FILE_BYTES) {
      errors.push(`${file.name} is over 10 MB. Try compressing it.`);
    } else if (runningCount >= MAX_UPLOAD_FILES) {
      errors.push("You can add up to 10 files.");
    } else {
      accepted.push(file);
      runningCount += 1;
    }
  }

  return { accepted, errors };
}

export function validateFileMagicBytes(
  bytes: Uint8Array,
  declaredMime: string
): boolean {
  if (bytes.length < 4) {
    return false;
  }
  if (declaredMime === "application/pdf") {
    return (
      bytes[0] === 0x25 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x44 &&
      bytes[3] === 0x46
    );
  }
  if (declaredMime === "image/jpeg") {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (declaredMime === "image/png") {
    return (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47
    );
  }
  return false;
}
