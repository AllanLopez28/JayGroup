import type { Metadata } from "next";
import {
  DocumentsView,
  type DocumentRowItem,
} from "@/components/portal/DocumentsView";
import { requirePortalPage } from "@/lib/portal/data";
import { getRenewalRepository } from "@/lib/renewals";
import { getActiveOption } from "@/lib/renewals/rules";

export const metadata: Metadata = {
  title: "Documents",
};

export default async function ResidentDashboardDocumentsPage() {
  const { data } = await requirePortalPage();
  const offer = await getRenewalRepository().getOffer(data.leaseId);

  const docs: DocumentRowItem[] = data.documents.map((d) => ({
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
      unitLabel={data.building.unit}
      buildingName={data.building.name}
      documents={docs}
    />
  );
}
