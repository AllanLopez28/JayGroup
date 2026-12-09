import { createHash } from "node:crypto";

// Internal keys are UUIDs; the readable reference (BK-2041, the-fleet, dr…) lives in `ref`.
// The UUID is derived from the entity kind and its ref (UUID v5 style), so foreign keys can
// be computed from a ref without a lookup and a reset re-creates the same keys.

const NAMESPACE = "jaygroup-demo:v1";

export type EntityKind =
  | "staff"
  | "building"
  | "unit"
  | "lease"
  | "resident"
  | "portal_account"
  | "rent_charge"
  | "rent_payment"
  | "payment"
  | "space"
  | "space_price"
  | "space_agreement"
  | "booking"
  | "key_request"
  | "document"
  | "renewal"
  | "renewal_question"
  | "announcement"
  | "feedback"
  | "outbox"
  | "audit"
  | "template";

export function uid(kind: EntityKind, ref: string): string {
  const hash = createHash("sha1").update(`${NAMESPACE}|${kind}|${ref}`).digest();
  const b = Buffer.from(hash.subarray(0, 16));
  b[6] = (b[6] & 0x0f) | 0x50; // version 5
  b[8] = (b[8] & 0x3f) | 0x80; // RFC 4122 variant
  const h = b.toString("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
