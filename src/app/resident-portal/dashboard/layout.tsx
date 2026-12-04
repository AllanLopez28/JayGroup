import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { PortalShell } from "@/components/portal/PortalShell";
import { getSession } from "@/lib/auth/session";
import { PORTAL_NAV_ITEMS, portalDemoData } from "@/lib/data/portal-demo";
import { siteConfig } from "@/lib/data/site";
import { getPaymentsMode } from "@/lib/env";
import { releaseExpiredAuthorizations } from "@/lib/payments/actions";
import { getPaymentRepository } from "@/lib/payments/repository";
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
  const session = await getSession();
  if (!session) {
    redirect("/resident-portal/login");
  }

  // Lazily release any booking card holds whose approval window has passed.
  try {
    await releaseExpiredAuthorizations();
  } catch (err) {
    console.error("[payments] lazy hold expiration check failed", {
      error: err instanceof Error ? err.message : "unknown",
    });
  }

  const demoPanelEnabled = isDemoPanelEnabled();
  const paymentsMode = getPaymentsMode();

  const [offer, requests, demoPayments] = await Promise.all([
    getRenewalRepository().getOffer(portalDemoData.leaseId),
    getPortalRepository().listRequests(undefined, portalDemoData.primaryResident.id),
    demoPanelEnabled
      ? getPaymentRepository().listAll()
      : Promise.resolve([]),
  ]);

  const notificationItems = notifications(offer, requests);

  return (
    <PortalShell
      logo={{
        src: siteConfig.logo.src,
        width: siteConfig.logo.width,
        height: siteConfig.logo.height,
        alt: siteConfig.logo.alt,
      }}
      navItems={PORTAL_NAV_ITEMS}
      renewalNeedsAttention={requiresAction(offer)}
      renewalStage={offer.stage}
      demoPanelEnabled={demoPanelEnabled}
      demoPayments={demoPayments}
      paymentsMode={paymentsMode}
      buildingTeam={portalDemoData.buildingTeam}
      resident={{
        fullName: portalDemoData.primaryResident.fullName,
        initials: portalDemoData.primaryResident.initials,
      }}
      notificationItems={notificationItems}
    >
      {children}
    </PortalShell>
  );
}
