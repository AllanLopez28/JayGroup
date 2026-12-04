import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { formatDateNY, formatMoneyCents } from "@/lib/clock";
import { portalDemoData } from "@/lib/data/portal-demo";
import { getLeaseDocumentService } from "@/lib/renewals";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const { id } = await context.params;
  const item = portalDemoData.paymentHistory.find((p) => p.id === id);
  if (!item) {
    return new NextResponse("Receipt not found", { status: 404 });
  }

  const bytes = getLeaseDocumentService().generateDemoPdf(
    `Payment Receipt · ${item.description}`,
    `${formatDateNY(item.dateIso)} · ${formatMoneyCents(item.amountCents, true)} · Paid (${portalDemoData.accountNumber})`
  );

  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="receipt_${item.id}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
