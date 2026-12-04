"use server";

import { revalidatePath } from "next/cache";
import { formatMoneyCents } from "@/lib/clock";
import { portalDemoData } from "@/lib/data/portal-demo";
import {
  RENEWAL_DEMO_CONSTANTS,
  createInitialRenewalOffer,
} from "@/lib/data/renewals-demo";
import { resetMockGatewayStore } from "@/lib/payments/mock-gateway";
import { resetCheckoutRateLimit } from "@/lib/payments/rate-limit";
import { getPaymentRepository } from "@/lib/payments/repository";
import { getPortalRepository } from "@/lib/portal/repository";
import { getRenewalRepository, isDemoPanelEnabled } from "@/lib/renewals";
import {
  approveUploadTransition,
  completeVisitTransition,
  confirmVisitTransition,
  countersignTransition,
  markEsignSentTransition,
  recordSignerSignedTransition,
  requestChangesTransition,
} from "@/lib/renewals/state";
import type { RenewalBanner, RenewalView } from "@/lib/renewals/types";

const ACTOR = "staff:demo";

function assertDemoEnabled(): void {
  if (!isDemoPanelEnabled()) {
    throw new Error("Demo actions are disabled in this environment.");
  }
}

function revalidateAllPortal() {
  revalidatePath("/resident-portal/dashboard", "layout");
  revalidatePath("/resident-portal/dashboard");
  revalidatePath("/resident-portal/dashboard/renewal");
  revalidatePath("/resident-portal/dashboard/documents");
  revalidatePath("/resident-portal/dashboard/payments");
  revalidatePath("/resident-portal/dashboard/extra-key");
  revalidatePath("/resident-portal/dashboard/amenities");
}

export async function demoJumpStage(
  targetView: RenewalView
): Promise<{ ok: true; redirectPath: string; banner?: RenewalBanner }> {
  assertDemoEnabled();
  const repo = getRenewalRepository();
  const base = createInitialRenewalOffer();
  const option12 = base.options[0];

  const needsAcceptedTerm =
    targetView !== "not_due" &&
    targetView !== "offer" &&
    targetView !== "review" &&
    targetView !== "declined";

  if (needsAcceptedTerm || targetView === "review") {
    base.selectedTermMonths = 12;
  }
  if (needsAcceptedTerm) {
    base.acceptedTermMonths = option12.termMonths;
    base.acceptedRentCents = option12.monthlyRentCents;
  }

  if (targetView === "esign_requested" || targetView === "esign_sent") {
    base.method = "esign";
  } else if (
    targetView === "visit_pick" ||
    targetView === "visit_requested" ||
    targetView === "visit_scheduled"
  ) {
    base.method = "visit";
    if (targetView !== "visit_pick") {
      base.signing.visit = {
        dateIso: "2027-05-12",
        windowStart: "14:00",
        windowLabel: "2–4 PM",
        phone: "(555) 010-0000",
        language: "English",
        attendeeIds: ["dr", "ar"],
        notes: "",
      };
    }
  } else if (
    targetView === "upload" ||
    targetView === "upload_review" ||
    targetView === "changes"
  ) {
    base.method = "upload";
    if (targetView === "upload_review" || targetView === "changes") {
      base.signing.uploads = [
        {
          version: 1,
          submittedAtIso: new Date().toISOString(),
          files: [
            {
              id: "demo-file-1",
              name: "signed-lease.pdf",
              mimeType: "application/pdf",
              sizeBytes: 2_400_000,
            },
          ],
        },
      ];
    }
    if (targetView === "changes") {
      base.signing.changeReasons = [...RENEWAL_DEMO_CONSTANTS.defaultChangeReasons];
      base.signing.changeComment = RENEWAL_DEMO_CONSTANTS.defaultChangeComment;
    }
  }

  if (targetView === "countersign" || targetView === "completed") {
    base.method = "esign";
    base.signing.signers = base.signing.signers.map((s) => ({
      ...s,
      signed: true,
    }));
  }

  if (targetView === "review") {
    base.stage = "offer";
  } else if (targetView === "visit_pick") {
    base.stage = "method";
  } else {
    base.stage = targetView;
  }

  await repo.saveOfferDirect(base);
  revalidateAllPortal();

  const stepQuery =
    targetView === "review"
      ? "?step=review"
      : targetView === "visit_pick"
        ? "?step=visit_pick"
        : "";

  const banner: RenewalBanner | undefined =
    targetView === "method"
      ? {
          kind: "ok",
          title: `Offer accepted: ${option12.termMonths} months at ${formatMoneyCents(option12.monthlyRentCents)}/month`,
          detail: `${base.manager.name} has been notified. Your rent and term are reserved.`,
        }
      : undefined;

  return {
    ok: true,
    redirectPath: `/resident-portal/dashboard/renewal${stepQuery}`,
    banner,
  };
}

export type DemoStaffActionType =
  | "esign_sent"
  | "next_signer"
  | "confirm_visit"
  | "propose_visit"
  | "complete_visit"
  | "approve_upload"
  | "request_changes"
  | "countersign";

export async function demoStaffAction(
  action: DemoStaffActionType
): Promise<{ ok: boolean; toast?: string; error?: string }> {
  assertDemoEnabled();
  const repo = getRenewalRepository();
  const offer = await repo.getOffer(portalDemoData.leaseId);

  try {
    if (action === "propose_visit") {
      return {
        ok: true,
        toast:
          "Demo: staff proposed Thu, May 13 · 4–6 PM. In production the resident accepts or picks another time.",
      };
    }

    if (action === "esign_sent") {
      const res = markEsignSentTransition(offer, ACTOR);
      await repo.saveOfferWithAudit(res.offer, res.audit);
      revalidateAllPortal();
      return { ok: true, toast: "Marked as sent via Dropbox Sign." };
    }

    if (action === "next_signer") {
      const nextUnsigned = offer.signing.signers.find((s) => !s.signed);
      const res = recordSignerSignedTransition(offer, ACTOR);
      await repo.saveOfferWithAudit(res.offer, res.audit);
      revalidateAllPortal();
      return {
        ok: true,
        toast: nextUnsigned ? `${nextUnsigned.name} signed.` : "All residents signed.",
      };
    }

    if (action === "confirm_visit") {
      const res = confirmVisitTransition(offer, ACTOR);
      await repo.saveOfferWithAudit(res.offer, res.audit);
      revalidateAllPortal();
      return { ok: true, toast: "Visit confirmed." };
    }

    if (action === "complete_visit") {
      const res = completeVisitTransition(offer, ACTOR);
      await repo.saveOfferWithAudit(res.offer, res.audit);
      revalidateAllPortal();
      return { ok: true, toast: "Visit marked completed — signed." };
    }

    if (action === "approve_upload") {
      const res = approveUploadTransition(offer, ACTOR);
      await repo.saveOfferWithAudit(res.offer, res.audit);
      revalidateAllPortal();
      return { ok: true, toast: "Upload approved." };
    }

    if (action === "request_changes") {
      const res = requestChangesTransition(
        offer,
        RENEWAL_DEMO_CONSTANTS.defaultChangeReasons,
        RENEWAL_DEMO_CONSTANTS.defaultChangeComment,
        ACTOR
      );
      await repo.saveOfferWithAudit(res.offer, res.audit);
      revalidateAllPortal();
      return { ok: true, toast: "Changes requested on uploaded lease." };
    }

    if (action === "countersign") {
      const res = countersignTransition(offer, ACTOR);
      await repo.saveOfferWithAudit(res.offer, res.audit);
      revalidateAllPortal();
      return { ok: true, toast: `${offer.manager.name} countersigned the lease.` };
    }

    return { ok: false, error: "Unknown demo action." };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Action not valid for current stage.",
    };
  }
}

export async function demoResetPortal(): Promise<{ ok: true }> {
  assertDemoEnabled();
  await getRenewalRepository().reset();
  await getPortalRepository().reset();
  await getPaymentRepository().reset();
  resetMockGatewayStore();
  resetCheckoutRateLimit();
  revalidateAllPortal();
  return { ok: true };
}
