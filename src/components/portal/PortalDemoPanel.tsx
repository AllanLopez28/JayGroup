"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useToast } from "@/components/sections/resident-portal/dashboard/ToastProvider";
import { formatMoneyCents } from "@/lib/clock";
import type { PaymentsMode } from "@/lib/env";
import {
  demoApproveBookingAction,
  demoDeclineBookingAction,
  demoExpireHoldsNowAction,
  demoRefundPaymentAction,
} from "@/lib/payments/demo-actions";
import type { PaymentRecord } from "@/lib/payments/types";
import {
  demoJumpStage,
  demoResetPortal,
  demoStaffAction,
} from "@/lib/renewals/demo-actions";
import type { DemoStaffActionType } from "@/lib/renewals/demo-actions";
import type { RenewalStage, RenewalView } from "@/lib/renewals/types";

const STAGE_OPTIONS: readonly [RenewalView, string][] = [
  ["not_due", "No offer yet"],
  ["offer", "1 · Offer received — choose term"],
  ["review", "2 · Review & accept"],
  ["method", "3 · Choose how to sign"],
  ["esign_requested", "3A · E-sign requested"],
  ["esign_sent", "3A · E-sign sent — tracking"],
  ["visit_pick", "3B · Schedule a visit"],
  ["visit_requested", "3B · Visit requested"],
  ["visit_scheduled", "3B · Visit confirmed"],
  ["upload", "3C · Download, sign & upload"],
  ["upload_review", "3C · Upload under review"],
  ["changes", "3C · Changes requested"],
  ["countersign", "4 · Awaiting final signature"],
  ["completed", "Renewed"],
  ["declined", "Not renewing"],
];

const STAFF_ACTIONS_BY_STAGE: Partial<
  Record<RenewalStage, readonly { action: DemoStaffActionType; label: string }[]>
> = {
  esign_requested: [
    { action: "esign_sent", label: "Mark sent via Dropbox Sign" },
  ],
  esign_sent: [{ action: "next_signer", label: "Next resident signs" }],
  visit_requested: [
    { action: "confirm_visit", label: "Confirm visit" },
    { action: "propose_visit", label: "Propose new time" },
  ],
  visit_scheduled: [{ action: "complete_visit", label: "Mark visit signed" }],
  upload_review: [
    { action: "approve_upload", label: "Approve upload" },
    { action: "request_changes", label: "Request changes" },
  ],
  countersign: [{ action: "countersign", label: "Mimi countersigns" }],
};

export interface PortalDemoPanelProps {
  currentStage: RenewalStage;
  payments: readonly PaymentRecord[];
  paymentsMode: PaymentsMode;
}

export function PortalDemoPanel({
  currentStage,
  payments,
  paymentsMode,
}: PortalDemoPanelProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [paymentsOpen, setPaymentsOpen] = useState(false);

  const staffActions = STAFF_ACTIONS_BY_STAGE[currentStage] ?? [];
  const activeHoldsCount = payments.filter(
    (p) => p.purpose === "space_booking" && p.status === "authorized"
  ).length;

  const handleJump = (view: RenewalView) => {
    startTransition(async () => {
      const res = await demoJumpStage(view);
      router.push(res.redirectPath);
      router.refresh();
    });
  };

  const handleStaff = (action: DemoStaffActionType) => {
    startTransition(async () => {
      const res = await demoStaffAction(action);
      if (res.toast) {
        showToast(res.toast, 3400);
      } else if (res.error) {
        showToast(res.error, 3400);
      }
      router.refresh();
    });
  };

  const handleReset = () => {
    startTransition(async () => {
      await demoResetPortal();
      router.push("/resident-portal/dashboard");
      router.refresh();
      showToast("Demo reset.", 2600);
    });
  };

  const runPaymentAction = (
    fn: () => Promise<{ ok: boolean; toast?: string; error?: string }>
  ) => {
    startTransition(async () => {
      const res = await fn();
      if (res.toast) {
        showToast(res.toast, 3400);
      } else if (res.error) {
        showToast(res.error, 3800);
      }
      router.refresh();
    });
  };

  return (
    <div
      className="rp-demo-bar"
      role="region"
      aria-label="Demo controls — not visible in production"
    >
      <div className="rp-demo-top">
        <span>
          <strong>Demo controls — not visible in production</strong>
        </span>
        <div className="rp-row" style={{ gap: 8 }}>
          <label htmlFor="rp-demo-stage">Renewal stage</label>
          <select
            id="rp-demo-stage"
            value={currentStage}
            disabled={isPending}
            onChange={(e) => handleJump(e.target.value as RenewalView)}
          >
            {STAGE_OPTIONS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>

          {staffActions.map((item) => (
            <button
              key={item.action}
              type="button"
              disabled={isPending}
              onClick={() => handleStaff(item.action)}
            >
              {item.label}
            </button>
          ))}

          <button
            type="button"
            aria-expanded={paymentsOpen}
            onClick={() => setPaymentsOpen((v) => !v)}
          >
            Payments ({payments.length}
            {activeHoldsCount > 0 ? ` · ${activeHoldsCount} hold` : ""})
          </button>

          <button type="button" disabled={isPending} onClick={handleReset}>
            Reset
          </button>
        </div>
      </div>

      {paymentsOpen && (
        <div className="rp-demo-payments">
          <div className="rp-demo-payments-head">
            <span>
              <strong>Payments</strong> · mode:{" "}
              <code>
                {paymentsMode === "stripe" ? "stripe (sandbox)" : "mock"}
              </code>
            </span>
            <button
              type="button"
              disabled={isPending}
              onClick={() => runPaymentAction(() => demoExpireHoldsNowAction())}
            >
              Expire holds now
            </button>
          </div>

          {payments.length === 0 ? (
            <p style={{ margin: "6px 0 0", opacity: 0.85 }}>
              No payments yet. Request an extra key or book the Resident Lounge
              to test.
            </p>
          ) : (
            <ul className="rp-demo-payments-list">
              {payments.map((p) => {
                const label =
                  p.purpose === "extra_key" ? "Extra key" : "Space booking";
                const canApprove =
                  p.purpose === "space_booking" && p.status === "authorized";
                const canRefund =
                  (p.purpose === "extra_key" && p.status === "paid") ||
                  (p.purpose === "space_booking" && p.status === "captured");

                return (
                  <li key={p.id} className="rp-demo-payments-row">
                    <span>
                      <strong>{label}</strong> ·{" "}
                      {formatMoneyCents(p.amountCents, true)} ·{" "}
                      <code>{p.status}</code>
                      {p.refundedCents > 0
                        ? ` (refunded ${formatMoneyCents(p.refundedCents, true)})`
                        : ""}
                      {p.paymentIntentId ? ` · ${p.paymentIntentId}` : ""}
                      {p.needsReview ? " · DISPUTE REVIEW" : ""}
                    </span>
                    <span className="rp-row" style={{ gap: 6 }}>
                      {canApprove && (
                        <>
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() =>
                              runPaymentAction(() =>
                                demoApproveBookingAction(p.requestId)
                              )
                            }
                          >
                            Approve (capture)
                          </button>
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() =>
                              runPaymentAction(() =>
                                demoDeclineBookingAction(p.requestId)
                              )
                            }
                          >
                            Decline (release)
                          </button>
                        </>
                      )}
                      {canRefund && (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            runPaymentAction(() =>
                              demoRefundPaymentAction(p.id)
                            )
                          }
                        >
                          Refund
                        </button>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
