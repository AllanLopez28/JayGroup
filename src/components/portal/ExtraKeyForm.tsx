"use client";

import { useActionState, useRef, useState } from "react";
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

export interface ExtraKeyFormProps {
  keyTypes: readonly PortalKeyType[];
  feePerKeyCents: number;
  minQty: number;
  maxQty: number;
  requests: readonly PortalRequestRecord[];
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
        Added to your next rent statement. Ready for pickup at the management
        office within 2 business days.
      </p>
    </Card>
  );
}

const initialState: ExtraKeyActionState = { status: "idle", seq: 0 };

export function ExtraKeyForm({
  keyTypes,
  feePerKeyCents,
  minQty,
  maxQty,
  requests,
}: ExtraKeyFormProps) {
  const [selectedType, setSelectedType] = useState<PortalKeyType["id"]>(
    keyTypes[0].id
  );
  const [quantity, setQuantity] = useState(minQty);
  const [reason, setReason] = useState("");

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

      {state.status === "ok" && state.requestTitle && (
        <Alert kind="ok" title={`Request sent: ${state.requestTitle}`}>
          We&apos;ll email you when it&apos;s ready for pickup at the management
          office.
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
                onChange={(e) => setReason(e.target.value)}
                placeholder="A spare set for my partner, who is moving in next month."
              />
            </div>

            <div className="rp-row is-ctas">
              <Button type="submit" arrow disabled={isPending}>
                {isPending ? "Sending..." : "Send request"}
              </Button>
            </div>
          </form>
        </Card>

        <div className="rp-aside">
          <KeyRequestSummary
            keyLabel={activeKeyType.label}
            quantity={quantity}
            feePerKeyCents={feePerKeyCents}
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
