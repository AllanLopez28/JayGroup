import { getSession } from "@/lib/auth/session";
import { getRenewalRepository } from "@/lib/renewals";
import { getActiveOption } from "@/lib/renewals/rules";
import { demoPdf } from "@/lib/storage/demo-pdf";
import { pdfResponse, safeFileName } from "@/lib/storage/download";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return new Response("Unauthorized", { status: 401 });
  }

  const offer = await getRenewalRepository().getOffer(session.leaseId);
  if (offer.stage !== "completed") {
    return new Response("Signed lease is not available yet.", { status: 403 });
  }

  const opt = getActiveOption(offer);
  const bytes = demoPdf(`Signed renewal lease (${offer.ref})`, [
    `${offer.unit} · ${offer.building}`,
    `${opt.termMonths} months · ${opt.startLabel} - ${opt.endLabel}`,
  ]);
  return pdfResponse(bytes, safeFileName(`Signed_Renewal_Lease_${offer.ref}`));
}
