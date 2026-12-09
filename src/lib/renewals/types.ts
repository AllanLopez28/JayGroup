export type SigningMethod = "esign" | "visit" | "upload";

export type RenewalStage =
  | "not_due"
  | "offer"
  | "method"
  | "esign_requested"
  | "esign_sent"
  | "visit_requested"
  | "visit_scheduled"
  | "upload"
  | "upload_review"
  | "changes"
  | "countersign"
  | "completed"
  | "declined";

export type RenewalView = RenewalStage | "review" | "visit_pick";

export interface RenewalManager {
  name: string;
  initials: string;
  role: string;
  phone: string;
  email: string;
}

export interface RenewalResident {
  id: string;
  name: string;
  initials: string;
  email: string;
}

export interface RenewalOption {
  termMonths: 12 | 24;
  monthlyRentCents: number;
  startIso: string;
  endIso: string;
  startLabel: string;
  endLabel: string;
  fixedUntilLabel: string;
}

export interface SignerTrack {
  residentId: string;
  name: string;
  initials: string;
  email: string;
  signed: boolean;
  reminderSent: boolean;
}

export interface VisitWindowOption {
  start: string;
  end: string;
  label: string;
}

export interface VisitTrack {
  dateIso: string;
  windowStart: string;
  windowLabel: string;
  phone: string;
  language: string;
  attendeeIds: string[];
  notes: string;
}

export interface UploadedFileMeta {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  /** Set by the server while saving a new upload; never read back into client props. */
  storageKey?: string;
}

export interface UploadVersion {
  version: number;
  submittedAtIso: string;
  files: UploadedFileMeta[];
}

export interface SigningTrack {
  signers: SignerTrack[];
  visit: VisitTrack | null;
  uploads: UploadVersion[];
  changeReasons: string[];
  changeComment: string | null;
}

export interface RenewalOffer {
  id: string;
  ref: string;
  leaseId: string;
  unit: string;
  building: string;
  photoUrl: string;
  currentRentCents: number;
  currentEndIso: string;
  currentEndLabel: string;
  respondByIso: string;
  signByIso: string;
  estOfferLabel: string;
  manager: RenewalManager;
  residents: RenewalResident[];
  options: RenewalOption[];
  stage: RenewalStage;
  selectedTermMonths: 12 | 24 | null;
  acceptedTermMonths: 12 | 24 | null;
  acceptedRentCents: number | null;
  method: SigningMethod | null;
  signing: SigningTrack;
  declineReason: string | null;
  viewedAtIso: string | null;
  updatedAtIso: string;
}

export interface AuditEvent {
  id: string;
  offerId: string;
  actor: string;
  action: string;
  fromStage: RenewalStage;
  toStage: RenewalStage;
  atIso: string;
  detail?: string;
}

export interface RenewalStatusSummary {
  tone: "" | "ok" | "err";
  icon: "clock" | "renew" | "warn" | "ok" | "flag" | "pen";
  title: string;
  description: string;
  ctaLabel: string;
  shortLabel: string;
  needsAttention: boolean;
}

export interface RenewalBanner {
  kind: "ok" | "info" | "warn" | "err";
  title: string;
  detail?: string;
}
