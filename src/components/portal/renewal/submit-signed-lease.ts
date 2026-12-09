"use client";

import { requestRenewalUploads, uploadSignedLease, type RenewalActionResult } from "@/lib/renewals/actions";
import { sendSignedUpload } from "@/lib/storage/browser-upload";

/**
 * Signed lease upload: the server issues one signed upload per file, the browser sends the
 * bytes straight to the private bucket, then the server verifies each file and records it.
 */
export async function submitSignedLease(fd: FormData): Promise<RenewalActionResult> {
  const files = fd.getAll("files").filter((entry): entry is File => entry instanceof File && entry.size > 0);
  const confirmAll = fd.get("confirmAll") === "on";
  if (!confirmAll) return { ok: false, error: "Please confirm every resident signed." };
  if (!files.length) return { ok: false, error: "Add your signed pages first." };

  const granted = await requestRenewalUploads(files.map((f) => ({ mime: f.type, size: f.size })));
  if (!granted.ok) return granted;

  const sent: { ticket: string; name: string }[] = [];
  for (let i = 0; i < files.length; i++) {
    const res = await sendSignedUpload(granted.grants[i], files[i]);
    if ("error" in res) return { ok: false, error: `${files[i].name}: ${res.error}` };
    sent.push({ ticket: res.ticket, name: files[i].name });
  }
  return uploadSignedLease({ confirmAll, files: sent });
}
