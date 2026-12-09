"use client";

import { requestAdminUpload } from "@/lib/admin/server/actions";
import { sendSignedUpload } from "@/lib/storage/browser-upload";

/** Signed upload of a staff file; returns the ticket for the command that uses it. */
export async function uploadStaffFile(area: "documents" | "agreements", file: File): Promise<{ ticket: string } | { error: string }> {
  const grant = await requestAdminUpload(area, file.type || "application/pdf", file.size).catch(() => ({ error: "Uploads are not available right now." }));
  if ("error" in grant) return grant;
  return sendSignedUpload(grant, file);
}
