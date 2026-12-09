// Entities and contracts of the staff-panel simulator.
// DEMO data loaded from the shared database. Money is always integer cents.
// Dates are naive New York local strings (see src/lib/admin/time.ts).

import type { KeyLifecycleStatus, BookingLifecycleStatus } from "@/lib/portal/repository";
import type { PaymentPurpose, PaymentStatus } from "@/lib/payments/types";
import type { RenewalOffer } from "@/lib/renewals/types";

export const ADMIN_STATE_VERSION = 1;

export type Capability =
  | "edit"
  | "approve"
  | "refund"
  | "keys"
  | "renew"
  | "publish"
  | "system"
  | "demo";

export type StaffRole = "admin" | "manager" | "staff" | "readonly";

/** "all" or a list of building ids (project ids, e.g. "the-fleet"). */
export type BuildingScope = "all" | readonly string[];

export interface DemoProfile {
  email: string;
  name: string;
  initials: string;
  role: StaffRole;
  roleLabel: string;
  buildings: BuildingScope;
}

/* ---------------- property ---------------- */

export interface AdminBuilding {
  /** Project id from src/lib/data/buildings.ts (identity source). */
  id: string;
  name: string;
  hood: string;
  address: string;
  photo: string | null;
  inDevelopment: boolean;
  /** Size of the reduced SAMPLE inventory used by the simulator (not the real unit count). */
  sampleUnits: number;
  managerName: string;
  teamPhone: string;
  teamEmail: string;
}

export type UnitStatus = "occupied" | "notice" | "vacant";

export interface AdminUnit {
  id: string;
  buildingId: string;
  label: string;
  floor: number;
  status: UnitStatus;
  /** Lease id for named demo households; generated units have none. */
  leaseId: string | null;
}

export type LeaseStatus = "active" | "notice" | "moving_out" | "former";
export type PortalAccess = "invited" | "active" | "disabled";

export interface AdminLease {
  id: string;
  buildingId: string;
  unitId: string;
  accountNumber: string;
  startIso: string;
  endIso: string;
  rentCents: number;
  depositCents: number;
  autopay: boolean;
  bankLabel: string | null;
  status: LeaseStatus;
}

export interface AdminResident {
  id: string;
  leaseId: string;
  isPrimary: boolean;
  fullName: string;
  email: string | null;
  phone: string | null;
  portal: PortalAccess;
  lastVisitIso: string | null;
}

/* ---------------- rent ---------------- */

export type RentMethod = "Autopay ACH" | "Manual" | "Other";

export interface RentPayment {
  id: string;
  amountCents: number;
  dateIso: string;
  method: RentMethod;
}

export interface RentCharge {
  id: string;
  leaseId: string;
  /** "YYYY-MM" */
  period: string;
  rentCents: number;
  lateFeeCents: number;
  waivedReason: string | null;
  payments: RentPayment[];
}

export type RentStatus = "due" | "paid" | "partial" | "overdue" | "late_fee_applied" | "waived";

/* ---------------- card payments ---------------- */

export interface AdminPaymentEvent {
  atIso: string;
  label: string;
  /** Simulated Stripe-like reference. Never a real Stripe id. */
  ref: string;
}

export interface AdminPaymentLineItem {
  label: string;
  amountCents: number;
}

export interface AdminPayment {
  id: string;
  purpose: PaymentPurpose;
  requestId: string;
  residentId: string;
  buildingId: string;
  amountCents: number;
  refundedCents: number;
  status: PaymentStatus;
  cardLabel: string | null;
  createdIso: string;
  approvalDeadline: string | null;
  needsReview: boolean;
  lineItems: AdminPaymentLineItem[];
  events: AdminPaymentEvent[];
}

/* ---------------- requests ---------------- */

/** Pricing snapshot copied onto a booking when it is created. */
export interface BookingQuote {
  pricingVersion: number;
  hourlyRateCents: number;
  hours: number;
  rentalCents: number;
  cleaningCents: number;
  totalCents: number;
  lateCancellationFeeCents: number;
  freeCancellationDays: number;
}

export interface AdminBooking {
  id: string;
  residentId: string;
  buildingId: string;
  spaceId: string;
  dateIso: string;
  startHour: number;
  durationHours: number;
  guests: string;
  status: BookingLifecycleStatus;
  quote: BookingQuote | null;
  agreement: { version: string; acceptedIso: string } | null;
  paymentId: string | null;
  approvalDeadline: string | null;
  declineReason: string | null;
  createdIso: string;
  checklist: Record<string, boolean>;
  notes: string[];
}

/** Extends the portal key states with the staff-side pickup steps. */
export type AdminKeyStatus = KeyLifecycleStatus | "ready_for_pickup" | "picked_up";

export interface AdminKeyRequest {
  id: string;
  residentId: string;
  buildingId: string;
  keyType: "Apartment key" | "Mailbox key" | "Building fob";
  quantity: number;
  unitPriceCents: number;
  totalCents: number;
  status: AdminKeyStatus;
  requestedIso: string;
  paidIso: string | null;
  paymentId: string | null;
  pickedUpBy: string | null;
  notes: string[];
}

/* ---------------- renewals ---------------- */

export interface RenewalQuestion {
  id: string;
  fromName: string;
  atIso: string;
  text: string;
  reply: { atIso: string; by: string; text: string } | null;
}

export interface AdminRenewal {
  /** Admin record id. Equals the offer ref (JG-REN-…) once an offer exists. */
  id: string;
  leaseId: string;
  residentId: string;
  hasOffer: boolean;
  /** Full domain offer, so src/lib/renewals/state.ts transitions can be reused. */
  offer: RenewalOffer;
  questions: RenewalQuestion[];
  createdIso: string | null;
  createdBy: string | null;
}

/* ---------------- communication ---------------- */

export interface AdminDocument {
  id: string;
  group: "bld" | "lease";
  title: string;
  meta: string;
  /** Building documents: "all" or building ids. Lease documents: null. */
  buildings: BuildingScope | null;
  leaseId: string | null;
  updatedIso: string;
  version: number;
  flag: string;
  visible: boolean;
  downloads: number;
  lead: boolean;
  /** "sample": generated demo PDF · "public": real file under /public · "upload": local file (lost on reload). */
  source: "sample" | "public" | "upload";
  publicHref: string | null;
  fileName: string | null;
  sizeBytes: number | null;
  auto: boolean;
}

export type AnnouncementStatus = "draft" | "scheduled" | "published" | "archived";
export type AnnouncementEffectiveStatus = AnnouncementStatus | "expired";
export type AnnouncementIcon = "drop" | "cal" | "therm" | "dollar" | "mega";

export interface AnnouncementAudience {
  buildings: BuildingScope;
  floors: [number, number] | null;
}

export interface AdminAnnouncement {
  id: string;
  category: string;
  icon: AnnouncementIcon;
  title: string;
  description: string;
  dateLabel: string;
  featured: boolean;
  featuredAmount: string;
  audience: AnnouncementAudience;
  status: AnnouncementStatus;
  publishIso: string;
  expireIso: string | null;
  sendEmail: boolean;
  readPct: number;
}

export type FeedbackStatus = "new" | "in_review" | "resolved" | "archived";

/** Anonymous feedback has no resident reference at all. */
export type FeedbackSender =
  | { kind: "resident"; residentId: string }
  | { kind: "anonymous" };

export interface AdminFeedback {
  id: string;
  buildingId: string;
  rating: number;
  topic: string;
  message: string;
  createdIso: string;
  status: FeedbackStatus;
  sender: FeedbackSender;
  replies: { atIso: string; by: string; text: string }[];
}

export interface SpacePricingVersion {
  version: number;
  effectiveIso: string;
  hourlyRateCents: number;
  minHours: number;
  cleaningFeeCents: number;
  maxGuests: number;
  overtimeMinutes: number;
  overtimeCents: number;
  lateCancellationFeeCents: number;
  freeCancellationDays: number;
}

export interface AgreementVersion {
  version: string;
  status: "draft" | "published";
  createdIso: string;
  fileName: string | null;
}

export interface AdminSpace {
  id: string;
  buildingId: string;
  category: string;
  name: string;
  openHour: number;
  closeHour: number;
  active: boolean;
  pricing: SpacePricingVersion[];
  agreements: AgreementVersion[];
  blocked: { dateIso: string; reason: string }[];
}

/** E-mail delivery is off: messages are recorded as not_sent (failed = no valid recipient). */
export type OutboxStatus = "not_sent" | "queued" | "failed";

export interface AdminMessage {
  id: string;
  to: string;
  subject: string;
  body: string;
  source: string;
  createdIso: string;
  status: OutboxStatus;
  attempts: number;
}

export type AuditEntity =
  | "payment"
  | "request"
  | "renewal"
  | "announcement"
  | "document"
  | "resident"
  | "rent"
  | "feedback"
  | "space"
  | "building"
  | "settings"
  | "demo"
  | "session";

export interface AdminAuditEntry {
  id: string;
  atIso: string;
  actor: string;
  entity: AuditEntity;
  refId: string;
  action: string;
  change: string | null;
  buildingId: string | "all";
}

export interface StaffUser {
  id: string;
  name: string;
  email: string;
  role: StaffRole;
  buildings: BuildingScope;
  active: boolean;
  invitedIso: string | null;
}

export interface Policies {
  bookingApprovalDays: number;
  lateFeeCents: number;
  lateFeeGraceDays: number;
  keySlaBusinessDays: number;
  keyPriceCents: number;
  maxKeysPerRequest: number;
  renewalLeadDays: number;
}

export interface EmailTemplate {
  id: string;
  name: string;
  subject: string;
  body: string;
}

export interface AdminState {
  version: typeof ADMIN_STATE_VERSION;
  todayIso: string;
  seq: number;
  buildings: AdminBuilding[];
  units: AdminUnit[];
  leases: AdminLease[];
  residents: AdminResident[];
  rent: RentCharge[];
  payments: AdminPayment[];
  bookings: AdminBooking[];
  keys: AdminKeyRequest[];
  renewals: AdminRenewal[];
  documents: AdminDocument[];
  announcements: AdminAnnouncement[];
  feedback: AdminFeedback[];
  spaces: AdminSpace[];
  outbox: AdminMessage[];
  audit: AdminAuditEntry[];
  staff: StaffUser[];
  policies: Policies;
  templates: EmailTemplate[];
}

/** Context for every command: who acts and what their demo profile allows. */
export interface CommandContext {
  profile: DemoProfile;
  /** Real wall-clock time; only its hours/minutes are used for stamps. */
  now?: Date;
}

export type CommandResult<T = undefined> =
  | { ok: true; state: AdminState; message: string; value?: T }
  | { ok: false; error: string };
