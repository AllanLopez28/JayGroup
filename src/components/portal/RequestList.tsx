import { EmptyState, StatusPill } from "@/components/portal/ui";
import type { PortalRequestRecord } from "@/lib/portal/repository";

export interface RequestListProps {
  requests: readonly PortalRequestRecord[];
  kind?: "key" | "booking";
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
      {list.map((item) => (
        <li key={item.id}>
          <span>
            <b>{item.title}</b>
            <small>{item.meta}</small>
          </span>
          <StatusPill tone="pend">{item.status}</StatusPill>
        </li>
      ))}
    </ul>
  );
}
