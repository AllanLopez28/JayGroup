// Mappings between the staff-panel simulator and the existing pure domain types.
// Nothing here talks to a gateway, repository or server action.

import type { KeyLifecycleStatus } from "@/lib/portal/repository";
import type {
  RenewalManager,
  RenewalOffer,
  RenewalOption,
  RenewalStage,
  SignerTrack,
  SigningMethod,
  VisitTrack,
} from "@/lib/renewals/types";
import type { AdminKeyStatus } from "@/lib/admin/types";
import { addDays, fmtDate } from "@/lib/admin/time";

/**
 * Building ids used by the HTML reference → project ids from src/lib/data/buildings.ts.
 * The simulator stores project ids only; this map documents the translation.
 */
export const REFERENCE_BUILDING_IDS: Readonly<Record<string, string>> = {
  "99fleet": "99-fleet",
  fleet: "the-fleet",
  inwood: "inwood",
  dome: "dome",
  sunrose: "sunrose",
  atlantic: "1889-atlantic",
  waterfront: "greenpoint-waterfront",
};

export function fromReferenceBuildingId(refId: string): string {
  const id = REFERENCE_BUILDING_IDS[refId];
  if (!id) {
    throw new Error(`Unknown reference building id: ${refId}`);
  }
  return id;
}

/**
 * The resident portal only knows KeyLifecycleStatus. The staff-side pickup steps
 * collapse to "paid_pending_pickup" until the portal adds them.
 * TODO(sync): add ready_for_pickup / picked_up to the portal model and drop this mapping.
 */
export function toPortalKeyStatus(status: AdminKeyStatus): KeyLifecycleStatus {
  if (status === "ready_for_pickup" || status === "picked_up") {
    return "paid_pending_pickup";
  }
  return status;
}

export function methodLabel(method: SigningMethod | null): string {
  if (method === "esign") return "E-sign";
  if (method === "visit") return "Visit";
  if (method === "upload") return "Upload";
  return "";
}

/** Big-step index used by the renewal detail stepper: Offer, Accept, Sign, Countersign, Renewed. */
export function renewalStepIndex(stage: RenewalStage): number {
  if (stage === "declined") return -1;
  if (stage === "not_due" || stage === "offer") return 0;
  if (stage === "method") return 1;
  if (stage === "countersign") return 3;
  if (stage === "completed") return 4;
  return 2;
}

function lastDayOfTerm(startIso: string, months: number): string {
  const [y, m] = startIso.split("-").map(Number);
  const total = y * 12 + (m - 1) + months;
  const nextStart = `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}-01`;
  return addDays(nextStart, -1);
}

const LABEL: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" };

export function buildRenewalOption(
  currentEndIso: string,
  termMonths: 12 | 24,
  monthlyRentCents: number
): RenewalOption {
  const startIso = addDays(currentEndIso, 1);
  const endIso = lastDayOfTerm(startIso, termMonths);
  return {
    termMonths,
    monthlyRentCents,
    startIso,
    endIso,
    startLabel: fmtDate(startIso, LABEL),
    endLabel: fmtDate(endIso, LABEL),
    fixedUntilLabel: fmtDate(endIso, LABEL),
  };
}

export interface RenewalOfferInput {
  ref: string;
  leaseId: string;
  unitLabel: string;
  buildingName: string;
  photoUrl: string;
  currentRentCents: number;
  currentEndIso: string;
  respondByIso: string;
  signByIso: string;
  estOfferLabel: string;
  manager: RenewalManager;
  residents: { id: string; name: string; email: string | null }[];
  signed: Record<string, boolean>;
  options: { termMonths: 12 | 24; rentCents: number }[];
  stage: RenewalStage;
  acceptedTermMonths: 12 | 24 | null;
  method: SigningMethod | null;
  visit: VisitTrack | null;
  uploads: RenewalOffer["signing"]["uploads"];
  declineReason: string | null;
  viewedAtIso: string | null;
  updatedAtIso: string;
}

function initialsOf(name: string): string {
  return name
    .split(" ")
    .map((x) => x[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

/** Builds a complete domain RenewalOffer so state.ts transitions can run on it. */
export function buildRenewalOffer(input: RenewalOfferInput): RenewalOffer {
  const options = input.options.map((o) => buildRenewalOption(input.currentEndIso, o.termMonths, o.rentCents));
  const accepted = input.acceptedTermMonths
    ? options.find((o) => o.termMonths === input.acceptedTermMonths) ?? null
    : null;
  const signers: SignerTrack[] = input.residents.map((r) => ({
    residentId: r.id,
    name: r.name,
    initials: initialsOf(r.name),
    email: r.email ?? "",
    signed: !!input.signed[r.id],
    reminderSent: false,
  }));
  return {
    id: input.ref,
    ref: input.ref,
    leaseId: input.leaseId,
    unit: `Unit ${input.unitLabel}`,
    building: input.buildingName,
    photoUrl: input.photoUrl,
    currentRentCents: input.currentRentCents,
    currentEndIso: input.currentEndIso,
    currentEndLabel: fmtDate(input.currentEndIso, LABEL),
    respondByIso: input.respondByIso,
    signByIso: input.signByIso,
    estOfferLabel: input.estOfferLabel,
    manager: input.manager,
    residents: input.residents.map((r) => ({
      id: r.id,
      name: r.name,
      initials: initialsOf(r.name),
      email: r.email ?? "",
    })),
    options,
    stage: input.stage,
    selectedTermMonths: input.acceptedTermMonths,
    acceptedTermMonths: input.acceptedTermMonths,
    acceptedRentCents: accepted ? accepted.monthlyRentCents : null,
    method: input.method,
    signing: {
      signers,
      visit: input.visit,
      uploads: input.uploads,
      changeReasons: [],
      changeComment: null,
    },
    declineReason: input.declineReason,
    viewedAtIso: input.viewedAtIso,
    updatedAtIso: input.updatedAtIso,
  };
}

export function acceptedOption(offer: RenewalOffer): RenewalOption | null {
  if (!offer.acceptedTermMonths) return null;
  return offer.options.find((o) => o.termMonths === offer.acceptedTermMonths) ?? null;
}
