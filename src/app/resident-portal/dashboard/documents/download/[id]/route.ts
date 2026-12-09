import { eq, sql } from "drizzle-orm";
import { getSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import * as t from "@/lib/db/schema";
import { withWriteLock } from "@/lib/db/tx";
import { getDataMode } from "@/lib/env";
import { logError } from "@/lib/log";
import { loadPortalData } from "@/lib/portal/data";
import { demoPdf } from "@/lib/storage/demo-pdf";
import { pdfResponse, safeFileName, storedFileResponse } from "@/lib/storage/download";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) {
    return new Response("Unauthorized", { status: 401 });
  }

  const { id } = await context.params;
  // Only documents this resident can see (their lease + their building).
  const data = await loadPortalData(session);
  const doc = data.documents.find((d) => d.id === id && !d.linkHref);
  if (!doc) {
    return new Response("Document not found", { status: 404 });
  }

  try {
    if (getDataMode() === "memory") {
      return pdfResponse(demoPdf(doc.title, [doc.meta]), safeFileName(doc.title));
    }
    const [row] = await getDb()
      .select({ storageKey: t.documents.storageKey, fileName: t.documents.fileName, mime: t.documents.mime })
      .from(t.documents)
      .where(eq(t.documents.ref, id));
    // Download counter (not in a staff preview: that is read-only).
    if (!session.viewAs) {
      await withWriteLock((tx) =>
        tx.update(t.documents).set({ downloads: sql`${t.documents.downloads} + 1` }).where(eq(t.documents.ref, id))
      );
    }
    if (!row?.storageKey) {
      return pdfResponse(demoPdf(doc.title, [doc.meta]), safeFileName(doc.title));
    }
    const ext = row.storageKey.split(".").pop() ?? "pdf";
    return storedFileResponse(row.storageKey, safeFileName(row.fileName ?? doc.title, ext), row.mime ?? "application/pdf");
  } catch (err) {
    logError("documents:download", err);
    return new Response("We couldn't open this file right now.", { status: 500 });
  }
}
