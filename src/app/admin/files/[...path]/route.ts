import { and, eq } from "drizzle-orm";
import { scopeStateFor } from "@/lib/admin/server/scope";
import { getStaffSession } from "@/lib/auth/staff-session";
import { getDb } from "@/lib/db/client";
import * as t from "@/lib/db/schema";
import { getDataMode } from "@/lib/env";
import { logError } from "@/lib/log";
import { getWorldState } from "@/lib/portal/data";
import { demoPdf } from "@/lib/storage/demo-pdf";
import { pdfResponse, safeFileName, storedFileResponse } from "@/lib/storage/download";

// Staff file downloads: staff session + building scope, then a 302 to a 60-second signed
// URL of the private bucket. Paths:
//   document/<documentRef>
//   agreement/<spaceRef>/<version>
//   renewal/<renewalRef>/<fileId>

const NOT_FOUND = () => new Response("File not found", { status: 404, headers: { "Cache-Control": "no-store" } });

interface StoredRow {
  storageKey: string | null;
  fileName: string | null;
  mime: string | null;
}

function serve(row: StoredRow | undefined, fallbackTitle: string, lines: string[]): Promise<Response> | Response {
  if (!row?.storageKey) return pdfResponse(demoPdf(fallbackTitle, lines), safeFileName(fallbackTitle));
  const ext = row.storageKey.split(".").pop() ?? "pdf";
  return storedFileResponse(row.storageKey, safeFileName(row.fileName ?? fallbackTitle, ext), row.mime ?? "application/pdf");
}

export async function GET(_request: Request, context: { params: Promise<{ path: string[] }> }) {
  const staff = await getStaffSession();
  if (!staff) return new Response("Unauthorized", { status: 401 });

  const parts = (await context.params).path.map((p) => decodeURIComponent(p));
  if (parts.some((p) => !/^[A-Za-z0-9._:-]{1,80}$/.test(p))) return NOT_FOUND();
  const [kind, a, b] = parts;
  const state = scopeStateFor(await getWorldState(), staff);
  const memory = getDataMode() === "memory";

  try {
    if (kind === "document" && parts.length === 2) {
      const doc = state.documents.find((d) => d.id === a);
      if (!doc) return NOT_FOUND();
      if (memory) return serve(undefined, doc.title, [doc.meta]);
      const [row] = await getDb()
        .select({ storageKey: t.documents.storageKey, fileName: t.documents.fileName, mime: t.documents.mime })
        .from(t.documents)
        .where(eq(t.documents.ref, a));
      return serve(row, doc.title, [doc.meta]);
    }

    if (kind === "agreement" && parts.length === 3) {
      const space = state.spaces.find((s) => s.id === a);
      const version = space?.agreements.find((v) => v.version === b);
      if (!space || !version) return NOT_FOUND();
      const title = `${space.name} · Usage agreement ${version.version}`;
      const lines = [`Space: ${space.name}`, `Version: ${version.version}`];
      if (memory) return serve(undefined, title, lines);
      const [row] = await getDb()
        .select({ storageKey: t.spaceAgreements.storageKey, fileName: t.spaceAgreements.fileName, mime: t.spaceAgreements.mime })
        .from(t.spaceAgreements)
        .innerJoin(t.spaces, eq(t.spaces.id, t.spaceAgreements.spaceId))
        .where(and(eq(t.spaces.ref, a), eq(t.spaceAgreements.version, b)));
      return serve(row, title, lines);
    }

    if (kind === "renewal" && parts.length === 3) {
      const renewal = state.renewals.find((r) => r.id === a);
      const file = renewal?.offer.signing.uploads.flatMap((u) => u.files).find((f) => f.id === b);
      if (!renewal || !file) return NOT_FOUND();
      const title = `Signed renewal ${renewal.id}`;
      const lines = [file.name];
      if (memory) return serve(undefined, title, lines);
      const [row] = await getDb()
        .select({ storageKey: t.renewalUploadFiles.storageKey, fileName: t.renewalUploadFiles.name, mime: t.renewalUploadFiles.mime })
        .from(t.renewalUploadFiles)
        .where(eq(t.renewalUploadFiles.id, b));
      return serve(row, title, lines);
    }
  } catch (err) {
    logError("admin:files", err);
    return new Response("We couldn't open this file right now.", { status: 500, headers: { "Cache-Control": "no-store" } });
  }
  return NOT_FOUND();
}
