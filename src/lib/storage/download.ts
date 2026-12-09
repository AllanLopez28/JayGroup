import "server-only";

// File responses. With the database: a 302 to a 60-second signed URL of the private
// bucket (the bucket itself is never public). In memory mode: the bytes directly.

import { getDataMode } from "@/lib/env";
import { getObjectStore } from "@/lib/storage";

const NO_STORE = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };

/** File name safe for Content-Disposition (letters, digits, dash, underscore, dot). */
export function safeFileName(name: string, ext = "pdf"): string {
  const base = name.replace(/\.[a-z0-9]{2,4}$/i, "").replace(/[^a-z0-9._-]+/gi, "_").replace(/^_+|_+$/g, "").slice(0, 80) || "file";
  return `${base}.${ext}`;
}

export async function storedFileResponse(key: string, downloadName: string, mime = "application/pdf"): Promise<Response> {
  const store = getObjectStore();
  if (getDataMode() === "memory") {
    const bytes = await store.get(key);
    if (!bytes) return new Response("File not found", { status: 404, headers: NO_STORE });
    return pdfResponse(bytes, downloadName, mime);
  }
  const url = await store.signedDownloadUrl(key, downloadName);
  return new Response(null, { status: 302, headers: { Location: url, ...NO_STORE } });
}

/** Generated file (receipts, demo copies). */
export function pdfResponse(bytes: Uint8Array, downloadName: string, mime = "application/pdf"): Response {
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": mime,
      "Content-Disposition": `attachment; filename="${downloadName}"`,
      "X-Content-Type-Options": "nosniff",
      ...NO_STORE,
    },
  });
}
