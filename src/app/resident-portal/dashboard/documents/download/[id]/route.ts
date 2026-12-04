import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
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
  const doc = portalDemoData.documents.find((d) => d.id === id);
  if (!doc) {
    return new NextResponse("Document not found", { status: 404 });
  }

  const bytes = getLeaseDocumentService().generateDemoPdf(doc.title, doc.meta);
  const safeName = doc.id.replace(/[^a-z0-9-]/gi, "_");

  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${safeName}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
