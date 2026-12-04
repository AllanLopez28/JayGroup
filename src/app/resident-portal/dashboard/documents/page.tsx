import type { Metadata } from "next";
import {
  DocumentsView,
  type DocumentRowItem,
} from "@/components/portal/DocumentsView";
import { portalDemoData } from "@/lib/data/portal-demo";
import { getRenewalRepository } from "@/lib/renewals";
import { getActiveOption } from "@/lib/renewals/rules";

export const metadata: Metadata = {
  title: "Documents",
};

export default async function ResidentDashboardDocumentsPage() {
  const offer = await getRenewalRepository().getOffer(portalDemoData.leaseId);

  const docs: DocumentRowItem[] = portalDemoData.documents.map((d) => ({
    id: d.id,
    group: d.group,
    title: d.title,
    meta: d.meta,
    lead: "lead" in d ? d.lead : undefined,
    flag: "flag" in d ? d.flag : undefined,
    linkHref: "linkHref" in d ? d.linkHref : undefined,
    linkLabel: "linkLabel" in d ? d.linkLabel : undefined,
    downloadUrl: `/resident-portal/dashboard/documents/download/${d.id}`,
  }));

  if (offer.stage === "completed") {
    const opt = getActiveOption(offer);
    docs.push({
      id: "signed-renewal-lease",
      group: "lease",
      title: "Renewal lease (fully signed)",
      meta: `${offer.ref} · ${opt.termMonths} months from ${opt.startLabel}`,
      lead: true,
      downloadUrl: "/resident-portal/dashboard/renewal/signed-lease",
    });
  }

  return (
    <DocumentsView
      unitLabel={portalDemoData.building.unit}
      buildingName={portalDemoData.building.name}
      documents={docs}
    />
  );
}
