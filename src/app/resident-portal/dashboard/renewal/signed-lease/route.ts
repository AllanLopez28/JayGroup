import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { portalDemoData } from "@/lib/data/portal-demo";
import { getLeaseDocumentService, getRenewalRepository } from "@/lib/renewals";
import { getActiveOption } from "@/lib/renewals/rules";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const offer = await getRenewalRepository().getOffer(portalDemoData.leaseId);
  if (offer.stage !== "completed") {
    return new NextResponse("Signed lease is not available yet.", {
      status: 403,
    });
  }

  const opt = getActiveOption(offer);
  const bytes = getLeaseDocumentService().generateDemoPdf(
    `Signed Renewal Lease (${offer.ref})`,
    `${opt.termMonths} months · ${opt.startLabel} - ${opt.endLabel}`
  );

  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="Signed_Renewal_Lease_${offer.ref}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
