import type {
  AuditEvent,
  RenewalOffer,
  RenewalStage,
  RenewalView,
  SigningMethod,
  UploadedFileMeta,
  VisitTrack,
} from "@/lib/renewals/types";

const ALLOWED_TRANSITIONS: Readonly<
  Record<RenewalStage, readonly RenewalStage[]>
> = {
  not_due: ["offer"],
  offer: ["method", "declined"],
  method: ["esign_requested", "visit_requested", "upload"],
  esign_requested: ["esign_sent", "method"],
  esign_sent: ["countersign", "method"],
  visit_requested: ["visit_scheduled", "visit_requested", "method"],
  visit_scheduled: ["countersign", "visit_requested", "method"],
  upload: ["upload_review", "method"],
  upload_review: ["countersign", "changes", "method"],
  changes: ["upload_review", "method"],
  countersign: ["completed"],
  completed: [],
  declined: ["offer"],
};

export interface TransitionResult {
  offer: RenewalOffer;
  audit: AuditEvent;
}

function assertTransition(from: RenewalStage, to: RenewalStage): void {
  const allowed = ALLOWED_TRANSITIONS[from];
  if (!allowed.includes(to)) {
    throw new Error(`Invalid renewal transition: ${from} -> ${to}`);
  }
}

function cloneOffer(offer: RenewalOffer): RenewalOffer {
  return {
    ...offer,
    manager: { ...offer.manager },
    residents: offer.residents.map((r) => ({ ...r })),
    options: offer.options.map((o) => ({ ...o })),
    signing: {
      signers: offer.signing.signers.map((s) => ({ ...s })),
      visit: offer.signing.visit
        ? {
            ...offer.signing.visit,
            attendeeIds: [...offer.signing.visit.attendeeIds],
          }
        : null,
      uploads: offer.signing.uploads.map((u) => ({
        ...u,
        files: u.files.map((f) => ({ ...f })),
      })),
      changeReasons: [...offer.signing.changeReasons],
      changeComment: offer.signing.changeComment,
    },
  };
}

function makeAudit(
  offer: RenewalOffer,
  actor: string,
  action: string,
  toStage: RenewalStage,
  detail?: string
): AuditEvent {
  return {
    id: crypto.randomUUID(),
    offerId: offer.id,
    actor,
    action,
    fromStage: offer.stage,
    toStage,
    atIso: new Date().toISOString(),
    ...(detail ? { detail } : {}),
  };
}

export function deriveView(
  offer: RenewalOffer,
  stepParam?: string | null
): RenewalView {
  if (stepParam === "review" && offer.stage === "offer") {
    return "review";
  }
  if (
    stepParam === "visit_pick" &&
    (offer.stage === "method" ||
      offer.stage === "visit_requested" ||
      offer.stage === "visit_scheduled")
  ) {
    return "visit_pick";
  }
  return offer.stage;
}

export function acceptOfferTransition(
  current: RenewalOffer,
  termMonths: 12 | 24,
  actor: string
): TransitionResult {
  assertTransition(current.stage, "method");
  if (current.acceptedTermMonths !== null) {
    throw new Error("Offer term and rent are immutable once accepted");
  }
  const option = current.options.find((o) => o.termMonths === termMonths);
  if (!option) {
    throw new Error(`Unknown term option: ${termMonths}`);
  }

  const next = cloneOffer(current);
  next.stage = "method";
  next.selectedTermMonths = option.termMonths;
  next.acceptedTermMonths = option.termMonths;
  next.acceptedRentCents = option.monthlyRentCents;
  next.updatedAtIso = new Date().toISOString();

  return {
    offer: next,
    audit: makeAudit(
      current,
      actor,
      "accept_offer",
      "method",
      `${option.termMonths} months at ${option.monthlyRentCents} cents`
    ),
  };
}

export function chooseMethodTransition(
  current: RenewalOffer,
  method: SigningMethod,
  actor: string
): TransitionResult {
  const target: RenewalStage =
    method === "esign"
      ? "esign_requested"
      : method === "upload"
        ? "upload"
        : "method";

  if (target !== "method") {
    assertTransition(current.stage, target);
  } else if (current.stage !== "method") {
    throw new Error(`Cannot choose visit from stage ${current.stage}`);
  }

  const next = cloneOffer(current);
  next.method = method;
  next.stage = target;
  next.updatedAtIso = new Date().toISOString();

  return {
    offer: next,
    audit: makeAudit(current, actor, "choose_signing_method", target, method),
  };
}

export function changeMethodTransition(
  current: RenewalOffer,
  actor: string
): TransitionResult {
  assertTransition(current.stage, "method");
  const next = cloneOffer(current);
  next.stage = "method";
  next.method = null;
  next.signing.signers = next.signing.signers.map((s) => ({
    ...s,
    signed: false,
    reminderSent: false,
  }));
  next.signing.visit = null;
  next.signing.changeReasons = [];
  next.signing.changeComment = null;
  next.updatedAtIso = new Date().toISOString();

  return {
    offer: next,
    audit: makeAudit(current, actor, "change_signing_method", "method"),
  };
}

export function requestVisitTransition(
  current: RenewalOffer,
  visit: VisitTrack,
  actor: string
): TransitionResult {
  assertTransition(current.stage, "visit_requested");
  const next = cloneOffer(current);
  next.method = "visit";
  next.stage = "visit_requested";
  next.signing.visit = {
    ...visit,
    attendeeIds: [...visit.attendeeIds],
  };
  next.updatedAtIso = new Date().toISOString();

  return {
    offer: next,
    audit: makeAudit(
      current,
      actor,
      "request_visit",
      "visit_requested",
      `${visit.dateIso} ${visit.windowStart}`
    ),
  };
}

export function cancelVisitTransition(
  current: RenewalOffer,
  actor: string
): TransitionResult {
  assertTransition(current.stage, "method");
  const next = cloneOffer(current);
  next.stage = "method";
  next.method = null;
  next.signing.visit = null;
  next.updatedAtIso = new Date().toISOString();

  return {
    offer: next,
    audit: makeAudit(current, actor, "cancel_visit", "method"),
  };
}

export function uploadLeaseTransition(
  current: RenewalOffer,
  files: UploadedFileMeta[],
  actor: string
): TransitionResult {
  assertTransition(current.stage, "upload_review");
  const next = cloneOffer(current);
  next.method = "upload";
  next.stage = "upload_review";
  const nextVersion = next.signing.uploads.length + 1;
  next.signing.uploads.push({
    version: nextVersion,
    submittedAtIso: new Date().toISOString(),
    files: files.map((f) => ({ ...f })),
  });
  next.signing.changeReasons = [];
  next.signing.changeComment = null;
  next.updatedAtIso = new Date().toISOString();

  return {
    offer: next,
    audit: makeAudit(
      current,
      actor,
      "upload_signed_lease",
      "upload_review",
      `v${nextVersion} (${files.length} files)`
    ),
  };
}

export function declineOfferTransition(
  current: RenewalOffer,
  reason: string | null,
  actor: string
): TransitionResult {
  assertTransition(current.stage, "declined");
  const next = cloneOffer(current);
  next.stage = "declined";
  next.declineReason = reason;
  next.updatedAtIso = new Date().toISOString();

  return {
    offer: next,
    audit: makeAudit(
      current,
      actor,
      "decline_renewal",
      "declined",
      reason ?? undefined
    ),
  };
}

export function markEsignSentTransition(
  current: RenewalOffer,
  actor: string
): TransitionResult {
  assertTransition(current.stage, "esign_sent");
  const next = cloneOffer(current);
  next.stage = "esign_sent";
  next.updatedAtIso = new Date().toISOString();

  return {
    offer: next,
    audit: makeAudit(current, actor, "staff_esign_sent", "esign_sent"),
  };
}

export function recordSignerSignedTransition(
  current: RenewalOffer,
  actor: string
): TransitionResult {
  if (current.stage !== "esign_sent") {
    throw new Error(`Cannot record signer signature in stage ${current.stage}`);
  }
  const next = cloneOffer(current);
  const nextUnsigned = next.signing.signers.find((s) => !s.signed);
  if (nextUnsigned) {
    nextUnsigned.signed = true;
  }
  const allSigned = next.signing.signers.every((s) => s.signed);
  const toStage: RenewalStage = allSigned ? "countersign" : "esign_sent";
  next.stage = toStage;
  next.updatedAtIso = new Date().toISOString();

  return {
    offer: next,
    audit: makeAudit(
      current,
      actor,
      "signer_signed",
      toStage,
      nextUnsigned?.name
    ),
  };
}

export function confirmVisitTransition(
  current: RenewalOffer,
  actor: string
): TransitionResult {
  assertTransition(current.stage, "visit_scheduled");
  const next = cloneOffer(current);
  next.stage = "visit_scheduled";
  next.updatedAtIso = new Date().toISOString();

  return {
    offer: next,
    audit: makeAudit(current, actor, "staff_confirm_visit", "visit_scheduled"),
  };
}

export function completeVisitTransition(
  current: RenewalOffer,
  actor: string
): TransitionResult {
  assertTransition(current.stage, "countersign");
  const next = cloneOffer(current);
  next.stage = "countersign";
  next.signing.signers = next.signing.signers.map((s) => ({
    ...s,
    signed: true,
  }));
  next.updatedAtIso = new Date().toISOString();

  return {
    offer: next,
    audit: makeAudit(current, actor, "staff_complete_visit", "countersign"),
  };
}

export function approveUploadTransition(
  current: RenewalOffer,
  actor: string
): TransitionResult {
  assertTransition(current.stage, "countersign");
  const next = cloneOffer(current);
  next.stage = "countersign";
  next.signing.signers = next.signing.signers.map((s) => ({
    ...s,
    signed: true,
  }));
  next.updatedAtIso = new Date().toISOString();

  return {
    offer: next,
    audit: makeAudit(current, actor, "staff_approve_upload", "countersign"),
  };
}

export function requestChangesTransition(
  current: RenewalOffer,
  reasons: readonly string[],
  comment: string,
  actor: string
): TransitionResult {
  assertTransition(current.stage, "changes");
  const next = cloneOffer(current);
  next.stage = "changes";
  next.signing.changeReasons = [...reasons];
  next.signing.changeComment = comment;
  next.updatedAtIso = new Date().toISOString();

  return {
    offer: next,
    audit: makeAudit(
      current,
      actor,
      "staff_request_changes",
      "changes",
      reasons.join("; ")
    ),
  };
}

export function countersignTransition(
  current: RenewalOffer,
  actor: string
): TransitionResult {
  assertTransition(current.stage, "completed");
  const next = cloneOffer(current);
  next.stage = "completed";
  next.updatedAtIso = new Date().toISOString();

  return {
    offer: next,
    audit: makeAudit(current, actor, "staff_countersign", "completed"),
  };
}
