import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { portalDemoData } from "@/lib/data/portal-demo";
import { getLeaseDocumentService, getRenewalRepository } from "@/lib/renewals";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const offer = await getRenewalRepository().getOffer(portalDemoData.leaseId);
  const bytes = getLeaseDocumentService().generateDemoPdf(
    `Renewal Lease (${offer.ref})`,
    `${offer.unit} · ${offer.building} · Unsigned copy for printing`
  );

  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="Renewal_Lease_${offer.ref}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
