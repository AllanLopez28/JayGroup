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
        return (
          <li key={item.id} className={isReadyKey ? "is-ready" : undefined}>
            <span>
              <b>{item.title}</b>
              <small>{item.meta}</small>
              {isReadyKey && (
                <small className="rp-req-pickup">
                  Ready at the front desk — bring a photo ID.
                </small>
              )}
            </span>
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
