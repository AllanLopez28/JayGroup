import type { PortalRequestRecord } from "@/lib/portal/repository";
import { renewalStatusSummary } from "@/lib/renewals/rules";
import type { RenewalOffer } from "@/lib/renewals/types";

export interface PortalNotificationItem {
  id: string;
  title: string;
  description: string;
  href: string;
}

export function notifications(
  offer: RenewalOffer,
  requests: readonly PortalRequestRecord[]
): PortalNotificationItem[] {
  const out: PortalNotificationItem[] = [];
  const renewal = renewalStatusSummary(offer);

  if (renewal.needsAttention) {
    out.push({
      id: `renewal-${offer.stage}`,
      title: renewal.title,
      description: renewal.description,
      href: "/resident-portal/dashboard/renewal",
    });
  }

  for (const req of requests.slice(0, 3)) {
    out.push({
      id: req.id,
      title: `${req.status}: ${req.title}`,
      description: req.meta,
      href:
        req.kind === "key"
          ? "/resident-portal/dashboard/extra-key"
          : "/resident-portal/dashboard/amenities",
    });
  }

  return out;
}
