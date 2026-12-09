import { getSession } from "@/lib/auth/session";
import { getRenewalRepository } from "@/lib/renewals";
import { demoPdf } from "@/lib/storage/demo-pdf";
import { pdfResponse, safeFileName } from "@/lib/storage/download";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return new Response("Unauthorized", { status: 401 });
  }

  const offer = await getRenewalRepository().getOffer(session.leaseId);
  if (!offer.options.length) {
    return new Response("No renewal lease yet.", { status: 404 });
  }
  const bytes = demoPdf(`Renewal lease (${offer.ref})`, [`${offer.unit} · ${offer.building}`, "Unsigned copy for printing"]);
  return pdfResponse(bytes, safeFileName(`Renewal_Lease_${offer.ref}`));
}
