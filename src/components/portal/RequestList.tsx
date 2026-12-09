import { PayNowButton } from "@/components/portal/PayNowButton";
import { EmptyState, StatusPill } from "@/components/portal/ui";
import type { PortalRequestRecord } from "@/lib/portal/repository";

export interface RequestListProps {
  requests: readonly PortalRequestRecord[];
  kind?: "key" | "booking";
}

function pillToneFor(
  item: PortalRequestRecord
): "ok" | "pend" | "err" | "muted" {
  switch (item.lifecycleStatus) {
    case "paid_pending_pickup":
    case "ready_for_pickup":
    case "approved":
      return "ok";
    case "declined":
    case "payment_not_completed":
      return "err";
    case "cancelled":
    case "picked_up":
    case "refunded":
      return "muted";
    default:
      return "pend";
  }
}

function needsPaymentAction(item: PortalRequestRecord): boolean {
  return (
    Boolean(item.paymentId) &&
    (item.lifecycleStatus === "pending_payment" ||
      item.lifecycleStatus === "payment_not_completed")
  );
}

function keyStepIndex(status: PortalRequestRecord["lifecycleStatus"]): number | null {
  switch (status) {
    case "paid_pending_pickup":
      return 0;
    case "ready_for_pickup":
      return 1;
    case "picked_up":
      return 2;
    default:
      return null;
  }
}

const KEY_PICKUP_STEPS = ["Paid", "Ready for pickup", "Picked up"] as const;

export function RequestList({ requests, kind }: RequestListProps) {
  const list = kind ? requests.filter((r) => r.kind === kind) : requests;

  if (list.length === 0) {
    return (
      <EmptyState
        title="No open requests"
        description={
          kind === "key"
            ? "Key requests you send will show up here."
            : "Key requests and space bookings you make will show up here."
        }
      />
    );
  }

  return (
    <ul className="rp-reqs">
      {list.map((item) => {
        const isReadyKey =
          item.kind === "key" && item.lifecycleStatus === "ready_for_pickup";
        const stepIdx =
          item.kind === "key" ? keyStepIndex(item.lifecycleStatus) : null;

        return (
          <li key={item.id} className={isReadyKey ? "is-ready" : undefined}>
            <div className="rp-req-main">
              <b>{item.title}</b>
              <small>{item.meta}</small>

              {stepIdx !== null && (
                <ol
                  className="rp-req-steps"
                  aria-label="Key request progress"
                >
                  {KEY_PICKUP_STEPS.map((label, idx) => {
                    const isDone =
                      idx < stepIdx || (stepIdx === 2 && idx === 2);
                    const isCurrent = idx === stepIdx && stepIdx < 2;
                    const cls = isDone
                      ? "is-done"
                      : isCurrent
                        ? isReadyKey && idx === 1
                          ? "is-ready-now"
                          : "is-cur"
                        : "";
                    return (
                      <li key={label} className={cls || undefined}>
                        <span className="rp-req-step-dot" aria-hidden="true">
                          {isDone ? "✓" : idx + 1}
                        </span>
                        <span>{label}</span>
                      </li>
                    );
                  })}
                </ol>
              )}

              {isReadyKey && (
                <p className="rp-req-pickup-box" role="status">
                  Your key is ready — stop by the front desk / management office
                  with a photo ID to pick it up.
                </p>
              )}
            </div>

            <div className="rp-req-right">
              <StatusPill tone={pillToneFor(item)}>{item.status}</StatusPill>
              {needsPaymentAction(item) && (
                <PayNowButton requestId={item.id} label="Pay now" />
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
