import "server-only";

// Browser uploads without passing bytes through Server Actions:
// 1) the server picks a random key and returns a one-time signed upload URL + a signed ticket;
// 2) the browser sends the file straight to the private bucket;
// 3) "finalize" verifies the ticket, re-reads the object and checks size (≤ 10 MB) and
//    magic bytes before anything points to it. A file that fails is deleted.

import { signToken, verifyToken } from "@/lib/auth/token";
import { getSessionSecret, getStorageEnv } from "@/lib/env";
import { ALLOWED_MIME, MAX_FILE_BYTES, getObjectStore, newUploadKey, type AllowedMime } from "@/lib/storage";

const TICKET_SECONDS = 15 * 60;

export interface UploadGrant {
  key: string;
  /** Signed upload token for supabase-js uploadToSignedUrl (one use). */
  token: string;
  bucket: string;
  /** Opaque ticket the browser hands back to finalize. */
  ticket: string;
}

export type UploadArea = "documents" | "agreements" | "renewals";

export function isAllowedMime(mime: string): mime is AllowedMime {
  return (ALLOWED_MIME as readonly string[]).includes(mime);
}

export async function grantUpload(area: UploadArea, mime: string, size: number, owner: string, sub?: string): Promise<UploadGrant | { error: string }> {
  if (!isAllowedMime(mime)) return { error: "Use a PDF, JPG or PNG file." };
  if (!Number.isInteger(size) || size <= 0) return { error: "The file is empty." };
  if (size > MAX_FILE_BYTES) return { error: "Files must be 10 MB or smaller." };
  const key = newUploadKey(area, mime, sub);
  const signed = await getObjectStore().signedUploadUrl(key);
  const ticket = await signToken(
    { k: "upload", sub: key, exp: Math.floor(Date.now() / 1000) + TICKET_SECONDS, mime, size, owner },
    getSessionSecret()
  );
  return { key, token: signed.token, bucket: getStorageEnv().bucket, ticket };
}

function magicOk(bytes: Uint8Array, mime: AllowedMime): boolean {
  const b = bytes;
  if (mime === "application/pdf") return b.length >= 5 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 && b[4] === 0x2d;
  if (mime === "image/png") return b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a;
  return b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
}

export interface FinalizedUpload {
  key: string;
  mime: AllowedMime;
  bytes: number;
}

/** Checks the stored object behind a ticket. Deletes it when it fails. */
export async function finalizeUpload(ticket: unknown, owner: string, area: UploadArea): Promise<FinalizedUpload | { error: string }> {
  if (typeof ticket !== "string") return { error: "Upload the file again." };
  const t = await verifyToken(ticket, getSessionSecret(), "upload");
  if (!t || t.owner !== owner || !t.sub.startsWith(`uploads/${area}/`) || !isAllowedMime(t.mime)) {
    return { error: "Upload the file again." };
  }
  const store = getObjectStore();
  const bytes = await store.get(t.sub);
  if (!bytes) return { error: "The upload did not finish. Try again." };
  if (bytes.length > MAX_FILE_BYTES || bytes.length === 0) {
    await store.remove([t.sub]);
    return { error: "Files must be 10 MB or smaller." };
  }
  if (!magicOk(bytes, t.mime)) {
    await store.remove([t.sub]);
    return { error: "The file content doesn't match a PDF, JPG or PNG." };
  }
  return { key: t.sub, mime: t.mime, bytes: bytes.length };
}
