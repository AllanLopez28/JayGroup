import type { Metadata } from "next";
import { RenewalClient } from "@/components/portal/renewal/RenewalClient";
import { todayIso } from "@/lib/clock";
import { portalDemoData } from "@/lib/data/portal-demo";
import { RENEWAL_DEMO_CONSTANTS } from "@/lib/data/renewals-demo";
import { getRenewalRepository } from "@/lib/renewals";
import { availableVisitDates } from "@/lib/renewals/rules";
import { deriveView } from "@/lib/renewals/state";

export const metadata: Metadata = {
  title: "Lease renewal",
};

export default async function ResidentDashboardRenewalPage({
  searchParams,
}: {
  searchParams: Promise<{ step?: string }>;
}) {
  const [{ step }, offer] = await Promise.all([
    searchParams,
    getRenewalRepository().getOffer(portalDemoData.leaseId),
  ]);

  const initialView = deriveView(offer, step);
  const visitDates = availableVisitDates(
    RENEWAL_DEMO_CONSTANTS.defaultVisitDateStartIso,
    offer.signByIso
  );

  return (
    <RenewalClient
      offer={offer}
      initialView={initialView}
      todayRenewalIso={todayIso("renewal")}
      visitDates={visitDates}
    />
  );
}
