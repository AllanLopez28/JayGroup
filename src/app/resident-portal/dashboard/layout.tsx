import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { PortalShell } from "@/components/portal/PortalShell";
import { getSession } from "@/lib/auth/session";
import { PORTAL_NAV_ITEMS, portalDemoData } from "@/lib/data/portal-demo";
import { siteConfig } from "@/lib/data/site";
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

  const [offer, requests] = await Promise.all([
    getRenewalRepository().getOffer(portalDemoData.leaseId),
    getPortalRepository().listRequests(),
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
      demoPanelEnabled={isDemoPanelEnabled()}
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
