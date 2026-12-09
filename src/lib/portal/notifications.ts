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
  requests: readonly PortalRequestRecord[],
  announcements: readonly { id: string; title: string; description: string; unread?: boolean }[] = []
): PortalNotificationItem[] {
  const out: PortalNotificationItem[] = [];

  // Prioritize keys ready for pickup at the top of the notification bell.
  const readyKeys = requests.filter(
    (req) => req.kind === "key" && req.lifecycleStatus === "ready_for_pickup"
  );
  for (const req of readyKeys) {
    const plural = (req.quantity ?? 1) > 1;
    out.push({
      id: `key-ready-${req.id}`,
      title: `${plural ? "Your keys are ready for pickup" : "Your key is ready for pickup"} · ${req.title}`,
      description:
        "Stop by the front desk to pick it up. Please bring a photo ID.",
      href: "/resident-portal/dashboard/extra-key",
    });
  }

  const renewal = renewalStatusSummary(offer);

  if (renewal.needsAttention) {
    out.push({
      id: `renewal-${offer.stage}`,
      title: renewal.title,
      description: renewal.description,
      href: "/resident-portal/dashboard/renewal",
    });
  }

  for (const a of announcements.filter((x) => x.unread).slice(0, 3)) {
    out.push({
      id: `announcement-${a.id}`,
      title: a.title,
      description: a.description,
      href: "/resident-portal/dashboard",
    });
  }

  const readyIds = new Set(readyKeys.map((k) => k.id));
  for (const req of requests.filter((r) => !readyIds.has(r.id)).slice(0, 3)) {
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
