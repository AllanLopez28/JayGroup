import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PortalShell } from "@/components/portal/PortalShell";
import { PortalDemoPanel } from "@/components/portal/PortalDemoPanel";
import { getPortalContext } from "@/lib/portal/context";
import { portalNavItems,portalShellContent } from "@/lib/data/residentDashboard";
import { portalNotifications } from "@/lib/portal/notifications";
import { requiresAction } from "@/lib/renewals/rules";
import { demoControlsEnabled } from "@/lib/renewals/repository";
import { siteConfig } from "@/lib/data/site";
import { fontVariables } from "@/lib/fonts";
export const metadata:Metadata={title:{default:"Resident Portal · The Jay Group",template:"%s · Resident Portal · The Jay Group"},robots:{index:false,follow:false}};
export default async function ResidentDashboardLayout({children}:{children:ReactNode}){
 const {resident,building,offer,requests}=await getPortalContext();
 return <div className={fontVariables}><PortalShell nav={portalNavItems} resident={resident} building={building} needsAttention={requiresAction(offer)} notifications={portalNotifications(offer,requests)} manageGo={portalShellContent.buildingTeam.manageGoUrl} logo={siteConfig.logo}>{children}{demoControlsEnabled()&&<PortalDemoPanel offer={offer}/>}</PortalShell></div>;
}
