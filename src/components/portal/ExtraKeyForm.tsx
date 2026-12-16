"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { PayNowButton } from "@/components/portal/PayNowButton";
import { RequestList } from "@/components/portal/RequestList";
import { PortalIcon } from "@/components/portal/icons/PortalIcons";
import { Alert, Button, Card } from "@/components/portal/ui";
import { formatMoneyCents } from "@/lib/clock";
import type { PortalKeyType } from "@/lib/data/portal-demo";
import {
  requestExtraKey,
  type ExtraKeyActionState,
} from "@/lib/portal/actions";
import type { PortalRequestRecord } from "@/lib/portal/repository";

export interface ExtraKeyCheckoutBanner {
  kind: "paid" | "pending" | "cancelled";
  title: string;
  detail?: string;
  requestId?: string;
}

export interface ExtraKeyFormProps {
  initialType?: PortalKeyType["id"];
  keyTypes: readonly PortalKeyType[];
  feePerKeyCents: number;
  minQty: number;
  maxQty: number;
  requests: readonly PortalRequestRecord[];
  checkoutBanner?: ExtraKeyCheckoutBanner;
}

function QuantityStepper({
  value,
  min,
  max,
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (next: number) => void;
}) {
  const minusRef = useRef<HTMLButtonElement>(null);
  const plusRef = useRef<HTMLButtonElement>(null);

  const adjust = (delta: number) => {
    const next = Math.min(max, Math.max(min, value + delta));
    onChange(next);
    if (delta < 0 && next <= min) {
      window.requestAnimationFrame(() => plusRef.current?.focus());
    } else if (delta > 0 && next >= max) {
      window.requestAnimationFrame(() => minusRef.current?.focus());
    }
  };

  return (
    <div className="rp-qty" role="group" aria-labelledby="rp-qty-label">
      <button
        ref={minusRef}
        type="button"
        aria-label="Fewer keys"
        disabled={value <= min}
        onClick={() => adjust(-1)}
      >
        −
      </button>
      <output aria-live="polite">{value}</output>
      <button
        ref={plusRef}
        type="button"
        aria-label="More keys"
        disabled={value >= max}
        onClick={() => adjust(1)}
      >
        +
      </button>
    </div>
  );
}

function KeyRequestSummary({
  keyLabel,
  quantity,
  feePerKeyCents,
}: {
  keyLabel: string;
  quantity: number;
  feePerKeyCents: number;
}) {
  return (
    <Card>
      <p className="rp-lbl">Your request</p>
      <div className="rp-sum-row">
        <span>Key type</span>
        <b>{keyLabel}</b>
      </div>
      <div className="rp-sum-row">
        <span>Quantity</span>
        <b>{quantity}</b>
      </div>
      <div className="rp-sum-row">
        <span>Fee per key</span>
        <b>{formatMoneyCents(feePerKeyCents, true)}</b>
      </div>
      <div className="rp-total">
        <span className="rp-muted">Total</span>
        <b>{formatMoneyCents(feePerKeyCents * quantity, true)}</b>
      </div>
      <p className="rp-muted" style={{ fontSize: 13.5, margin: "8px 0 0" }}>
        Paid securely at checkout. Ready for pickup at the management office
        within 2 business days.
      </p>
    </Card>
  );
}

const initialState: ExtraKeyActionState = { status: "idle", seq: 0 };

export function ExtraKeyForm({
  initialType,
  keyTypes,
  feePerKeyCents,
  minQty,
  maxQty,
  requests,
  checkoutBanner,
}: ExtraKeyFormProps) {
  const router = useRouter();
  const [selectedType, setSelectedType] = useState<PortalKeyType["id"]>(
    initialType ?? keyTypes[0].id
  );
  const [quantity, setQuantity] = useState(minQty);
  const [reason, setReason] = useState("");
  const retryCountRef = useRef(0);

  // Short client retry if resident returned from Checkout before webhook/confirmation settled.
  useEffect(() => {
    if (checkoutBanner?.kind !== "pending" || retryCountRef.current >= 3) {
      return;
    }
    const timer = window.setTimeout(() => {
      retryCountRef.current += 1;
      router.refresh();
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [checkoutBanner?.kind, router]);

  const [state, formAction, isPending] = useActionState(
    async (prev: ExtraKeyActionState, fd: FormData) => {
      const res = await requestExtraKey(prev, fd);
      if (res.status === "ok") {
        setSelectedType(keyTypes[0].id);
        setQuantity(minQty);
        setReason("");
      }
      return res;
    },
    initialState
  );

  const activeKeyType =
    keyTypes.find((k) => k.id === selectedType) ?? keyTypes[0];
  const readyKeys = requests.filter(
    (r) => r.lifecycleStatus === "ready_for_pickup"
  );
  const readyKeysTotalQty = readyKeys.reduce(
    (sum, item) => sum + (item.quantity ?? 1),
    0
  );

  return (
    <div>
      <div className="rp-phead">
        <div>
          <p className="rp-eyebrow">Keys and fobs</p>
          <h1 tabIndex={-1}>Request an extra key</h1>
          <p className="rp-muted" style={{ margin: "8px 0 0" }}>
            Approved keys are ready for pickup at the management office within 2
            business days.
          </p>
        </div>
      </div>

      {readyKeys.length > 0 && (
        <Alert
          kind="ok"
          title={
            readyKeysTotalQty > 1
              ? "Your keys are ready for pickup"
              : "Your key is ready for pickup"
          }
        >
          <p style={{ margin: "4px 0 0" }}>
            {readyKeys.map((k) => k.title).join(", ")} — ready at the front
            desk / management office. Stop by to pick{" "}
            {readyKeysTotalQty > 1 ? "them" : "it"} up and bring a photo ID.
          </p>
        </Alert>
      )}

      {checkoutBanner?.kind === "paid" && (
        <Alert kind="ok" title={checkoutBanner.title}>
          {checkoutBanner.detail ??
            "We'll let you know when it's ready for pickup at the management office."}
        </Alert>
      )}

      {checkoutBanner?.kind === "pending" && (
        <Alert kind="info" title={checkoutBanner.title}>
          We&apos;re checking your payment status with Stripe. This page will
          update shortly.
        </Alert>
      )}

      {checkoutBanner?.kind === "cancelled" && (
        <Alert kind="warn" title={checkoutBanner.title}>
          {checkoutBanner.requestId && (
            <div style={{ marginTop: 10 }}>
              <PayNowButton
                requestId={checkoutBanner.requestId}
                label="Pay now"
              />
            </div>
          )}
        </Alert>
      )}

      {state.status === "error" && state.error && (
        <Alert kind="err" title={state.error} />
      )}

      <div className="rp-grid">
        <Card>
          <form action={formAction} noValidate>
            <input type="hidden" name="quantity" value={quantity} />

            <fieldset className="rp-fieldset">
              <legend>Key type</legend>
              <div className="rp-ktypes">
                {keyTypes.map((kt) => (
                  <label key={kt.id} className="rp-opt">
                    <input
                      type="radio"
                      name="keyType"
                      value={kt.id}
                      checked={selectedType === kt.id}
                      disabled={isPending}
                      onChange={() => setSelectedType(kt.id)}
                    />
                    <span className="rp-opt-box">
                      <span className="rp-radio-dot" aria-hidden="true" />
                      <span className="rp-opt-ic">
                        <PortalIcon name={kt.icon} size={20} />
                      </span>
                      <b>{kt.label}</b>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="rp-field">
              <span
                id="rp-qty-label"
                style={{ fontSize: 14, fontWeight: 700 }}
              >
                Quantity
              </span>
              <QuantityStepper
                value={quantity}
                min={minQty}
                max={maxQty}
                onChange={setQuantity}
              />
            </div>

            <div className="rp-field">
              <label htmlFor="rp-key-reason">
                Reason{" "}
                <span className="rp-muted" style={{ fontWeight: 500 }}>
                  (optional)
                </span>
              </label>
              <textarea
                id="rp-key-reason"
                name="reason"
                maxLength={300}
                value={reason}
                disabled={isPending}
                onChange={(e) => setReason(e.target.value)}
                placeholder="A spare set for my partner, who is moving in next month."
              />
            </div>

            <div className="rp-row is-ctas">
              <Button
                type="submit"
                arrow
                disabled={isPending}
                aria-busy={isPending}
              >
                {isPending ? "Opening secure checkout…" : "Continue to Stripe"}
              </Button>
            </div>
            <p
              className="rp-muted"
              style={{ fontSize: 13, margin: "10px 0 0" }}
            >
              You&apos;ll pay securely with Stripe — card, Apple Pay or Link.
            </p>
          </form>
        </Card>

        <div className="rp-aside">
          <KeyRequestSummary
            keyLabel={activeKeyType.label}
            quantity={quantity}
            feePerKeyCents={activeKeyType.unitPriceCents ?? feePerKeyCents}
          />
          <Card>
            <p className="rp-lbl">Your key requests</p>
            <RequestList requests={requests} kind="key" />
          </Card>
        </div>
      </div>
    </div>
  );
}
