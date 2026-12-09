import { pgSchema } from "drizzle-orm/pg-core";

/** Every table lives in `app` (not `public`), so the Supabase Data API cannot reach it. */
export const app = pgSchema("app");

export const staffRole = app.enum("staff_role", ["admin", "manager", "staff", "readonly"]);
export const unitStatus = app.enum("unit_status", ["occupied", "notice", "vacant"]);
export const leaseStatus = app.enum("lease_status", ["active", "notice", "moving_out", "former"]);
export const portalAccess = app.enum("portal_access", ["invited", "active", "disabled"]);
export const leaseResidentRole = app.enum("lease_resident_role", ["primary", "co_resident"]);
export const rentMethod = app.enum("rent_method", ["autopay_ach", "manual", "other"]);

export const paymentPurpose = app.enum("payment_purpose", ["extra_key", "space_booking"]);
export const paymentStatus = app.enum("payment_status", [
  "pending_payment",
  "paid",
  "authorized",
  "captured",
  "released",
  "expired",
  "failed",
  "refunded",
  "partially_refunded",
]);

export const bookingStatus = app.enum("booking_status", [
  "requested",
  "pending_payment",
  "pending_approval",
  "approved",
  "declined",
  "cancelled",
  "payment_not_completed",
]);
export const keyRequestStatus = app.enum("key_request_status", [
  "pending_payment",
  "paid_pending_pickup",
  "ready_for_pickup",
  "picked_up",
  "payment_not_completed",
  "refunded",
]);
export const keyType = app.enum("key_type", ["apartment", "mailbox", "fob"]);
export const agreementStatus = app.enum("agreement_status", ["draft", "published"]);

export const documentScope = app.enum("document_scope", ["building", "lease"]);
export const documentSource = app.enum("document_source", ["sample", "public", "upload"]);

export const renewalStage = app.enum("renewal_stage", [
  "not_due",
  "offer",
  "method",
  "esign_requested",
  "esign_sent",
  "visit_requested",
  "visit_scheduled",
  "upload",
  "upload_review",
  "changes",
  "countersign",
  "completed",
  "declined",
]);
export const signingMethod = app.enum("signing_method", ["esign", "visit", "upload"]);

export const announcementStatus = app.enum("announcement_status", ["draft", "scheduled", "published", "archived"]);
export const announcementIcon = app.enum("announcement_icon", ["drop", "cal", "therm", "dollar", "mega"]);
export const feedbackStatus = app.enum("feedback_status", ["new", "in_review", "resolved", "archived"]);
export const outboxStatus = app.enum("outbox_status", ["not_sent", "queued", "failed"]);
export const auditEntity = app.enum("audit_entity", [
  "payment",
  "request",
  "renewal",
  "announcement",
  "document",
  "resident",
  "rent",
  "feedback",
  "space",
  "building",
  "settings",
  "demo",
  "session",
]);
