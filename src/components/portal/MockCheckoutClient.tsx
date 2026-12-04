"use client";

import { useState, useTransition } from "react";
import { Alert, Button, Card } from "@/components/portal/ui";
import { formatMoneyCents } from "@/lib/clock";
import { submitMockCheckoutAction } from "@/lib/payments/demo-actions";
import type { PaymentLineItem, PaymentPurpose } from "@/lib/payments/types";

export interface MockCheckoutClientProps {
  sessionId: string;
  purpose: PaymentPurpose;
  manualCapture: boolean;
  unitLabel: string;
  amountCents: number;
  lineItems: readonly PaymentLineItem[];
}

export function MockCheckoutClient({
  sessionId,
  purpose,
  manualCapture,
  unitLabel,
  amountCents,
  lineItems,
}: MockCheckoutClientProps) {
  const [isPending, startTransition] = useTransition();
  const [activeAction, setActiveAction] = useState<
    "pay" | "decline" | "cancel" | null
  >(null);
  const [error, setError] = useState<string | null>(null);

  const runOutcome = (outcome: "pay" | "decline" | "cancel") => {
    setError(null);
    setActiveAction(outcome);
    startTransition(async () => {
      const res = await submitMockCheckoutAction(sessionId, outcome);
      if (res?.error) {
        setError(res.error);
        setActiveAction(null);
      }
    });
  };

  return (
    <div style={{ maxWidth: 560, margin: "12px auto" }}>
      <Alert kind="info" title="Test checkout — no real payment">
        Simulated Stripe Checkout (PAYMENTS_MODE=mock). Choose an outcome below
        to test the resident portal flow.
      </Alert>

      {error && <Alert kind="err" title={error} />}

      <Card>
        <p className="rp-lbl">
          {manualCapture
            ? "Card authorization hold (mock)"
            : "Immediate payment (mock)"}
        </p>
        <h1 style={{ margin: "0 0 6px", fontSize: 22 }}>
          {purpose === "extra_key"
            ? "Extra key request"
            : "Common space reservation"}
        </h1>
        <p className="rp-muted" style={{ margin: "0 0 18px", fontSize: 14 }}>
          {unitLabel} ·{" "}
          {manualCapture
            ? "Your card is only charged if The Fleet approves your reservation."
            : "Your key will be ready for pickup after payment."}
        </p>

        <div style={{ marginBottom: 16 }}>
          {lineItems.map((item) => (
            <div key={item.label} className="rp-sum-row">
              <span>
                {item.label}
                {item.quantity > 1 ? ` × ${item.quantity}` : ""}
              </span>
              <b>
                {formatMoneyCents(item.unitAmountCents * item.quantity, true)}
              </b>
            </div>
          ))}
          <div className="rp-total">
            <span className="rp-muted">
              {manualCapture ? "Total hold" : "Total due"}
            </span>
            <b>{formatMoneyCents(amountCents, true)}</b>
          </div>
        </div>

        <div className="rp-row" style={{ marginTop: 20 }}>
          <Button
            type="button"
            disabled={isPending}
            aria-busy={isPending && activeAction === "pay"}
            onClick={() => runOutcome("pay")}
          >
            {isPending && activeAction === "pay"
              ? "Processing…"
              : "Pay (test)"}
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isPending}
            aria-busy={isPending && activeAction === "decline"}
            onClick={() => runOutcome("decline")}
          >
            Decline (test)
          </Button>

          <button
            type="button"
            className="rp-link is-quiet"
            disabled={isPending}
            onClick={() => runOutcome("cancel")}
          >
            Cancel
          </button>
        </div>
      </Card>
    </div>
  );
}
