import type { Metadata } from "next";
import { ExtraKeyForm } from "@/components/portal/ExtraKeyForm";
import { portalDemoData } from "@/lib/data/portal-demo";
import { getPortalRepository } from "@/lib/portal/repository";

export const metadata: Metadata = {
  title: "Extra key",
};

export default async function ResidentDashboardExtraKeyPage() {
  const requests = await getPortalRepository().listRequests("key");

  return (
    <ExtraKeyForm
      keyTypes={portalDemoData.keys.types}
      feePerKeyCents={portalDemoData.keys.feePerKeyCents}
      minQty={portalDemoData.keys.minQty}
      maxQty={portalDemoData.keys.maxQty}
      requests={requests}
    />
  );
}
