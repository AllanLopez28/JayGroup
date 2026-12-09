import type { Metadata } from "next";
import { RenewalClient } from "@/components/portal/renewal/RenewalClient";
import { addDays } from "@/lib/admin/time";
import { requirePortalPage } from "@/lib/portal/data";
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
  const { data } = await requirePortalPage();
  const [{ step }, offer] = await Promise.all([
    searchParams,
    getRenewalRepository().getOffer(data.leaseId),
  ]);

  const initialView = deriveView(offer, step);
  const visitDates = availableVisitDates(
    addDays(data.todayIso, 1),
    offer.signByIso
  );

  return (
    <RenewalClient
      offer={offer}
      initialView={initialView}
      todayRenewalIso={data.todayIso}
      visitDates={visitDates}
    />
  );
}
