import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PortalShell } from "@/components/portal/PortalShell";
import { StaffPreviewStrip } from "@/components/portal/StaffPreviewStrip";
import { PORTAL_NAV_ITEMS } from "@/lib/data/portal-demo";
import { siteConfig } from "@/lib/data/site";
import { getPaymentsMode } from "@/lib/env";
import { logError } from "@/lib/log";
import { releaseExpiredAuthorizations } from "@/lib/payments/actions";
import { getPaymentRepository } from "@/lib/payments/repository";
import { requirePortalPage } from "@/lib/portal/data";
import { notifications } from "@/lib/portal/notifications";
import { getPortalRepository } from "@/lib/portal/repository";
import { getRenewalRepository, isDemoPanelEnabled } from "@/lib/renewals";
import { requiresAction } from "@/lib/renewals/rules";

export const metadata: Metadata = {
  title: {
    default: "Overview · Resident Portal · The Jay Group",
    template: "%s · Resident Portal · The Jay Group",
  },
  robots: {
    index: false,
    follow: false,
  },
};

export default async function ResidentDashboardLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  const { session, data } = await requirePortalPage();

  // Lazily release any booking card holds whose approval window has passed.
  try {
    await releaseExpiredAuthorizations();
  } catch (err) {
    logError("payments:release-expired-holds", err);
  }

  const demoPanelEnabled = isDemoPanelEnabled() && !session.viewAs;
  const paymentsMode = getPaymentsMode();

  const [offer, requests, demoPayments] = await Promise.all([
    getRenewalRepository().getOffer(data.leaseId),
    getPortalRepository().listRequests(undefined, session.residentId),
    demoPanelEnabled
      ? getPaymentRepository().listForResident(session.residentId)
      : Promise.resolve([]),
  ]);

  const notificationItems = notifications(offer, requests, data.announcements.items);
  const readyKeysCount = requests.filter(
    (req) => req.kind === "key" && req.lifecycleStatus === "ready_for_pickup"
  ).length;

  return (
    <>
      {session.viewAs ? (
        <StaffPreviewStrip staffName={session.viewAs.staffName} residentName={data.primaryResident.fullName} />
      ) : null}
      <PortalShell
        logo={{
          src: siteConfig.logo.src,
          width: siteConfig.logo.width,
          height: siteConfig.logo.height,
          alt: siteConfig.logo.alt,
        }}
        navItems={PORTAL_NAV_ITEMS}
        renewalNeedsAttention={requiresAction(offer)}
        readyKeysCount={readyKeysCount}
        renewalStage={offer.stage}
        demoPanelEnabled={demoPanelEnabled}
        demoPayments={demoPayments}
        paymentsMode={paymentsMode}
        buildingTeam={data.buildingTeam}
        resident={{
          fullName: data.primaryResident.fullName,
          initials: data.primaryResident.initials,
        }}
        notificationItems={notificationItems}
      >
        {children}
      </PortalShell>
    </>
  );
}
