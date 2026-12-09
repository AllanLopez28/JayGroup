import { getSession } from "@/lib/auth/session";
import { formatDateNY, formatMoneyCents } from "@/lib/clock";
import { loadPortalData } from "@/lib/portal/data";
import { demoPdf } from "@/lib/storage/demo-pdf";
import { pdfResponse, safeFileName } from "@/lib/storage/download";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) {
    return new Response("Unauthorized", { status: 401 });
  }

  const { id } = await context.params;
  const data = await loadPortalData(session);
  const item = data.paymentHistory.find((p) => p.id === id);
  if (!item) {
    return new Response("Receipt not found", { status: 404 });
  }

  const bytes = demoPdf(`Payment receipt · ${item.description}`, [
    `${data.building.name} · ${data.building.unit} · Account ${data.accountNumber}`,
    `${formatDateNY(item.dateIso)} · ${formatMoneyCents(item.amountCents, true)} · Paid`,
    `Reference ${item.id}`,
  ]);
  return pdfResponse(bytes, safeFileName(`receipt_${item.id}`));
}
