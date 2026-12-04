export type Term = 12 | 24;
export type SigningMethod = "esign" | "visit" | "upload";
export type OfferStatus = "not_due" | "offered" | "accepted" | "completed" | "declined";
export type RenewalView = "not_due" | "offer" | "review" | "method" | "esign_requested" | "esign_sent" | "visit_pick" | "visit_requested" | "visit_scheduled" | "upload" | "upload_review" | "changes" | "countersign" | "completed" | "declined";
export interface LeaseOption { term: Term; rentCents: number; start: string; end: string; fixedUntil: string }
export interface Signer { id: string; name: string; initials: string; email: string; signedAt?: string }
export interface Visit { date: string; window: string; attendees: string[]; phone: string; language: string; notes: string; proposed?: boolean }
export interface UploadFile { id: string; name: string; size: number; type: string; hash: string }
export interface UploadVersion { number: number; submittedAt: string; files: UploadFile[] }
export type SigningStatus = { esign: "requested" | "sent" | "signed"; visit: "picking" | "requested" | "scheduled" | "signed"; upload: "picking" | "review" | "changes" | "signed" };
export type SigningTrack =
 | { method: "esign"; status: SigningStatus["esign"]; signers: Signer[]; email: string }
 | { method: "visit"; status: SigningStatus["visit"]; signers: Signer[]; visit?: Visit }
 | { method: "upload"; status: SigningStatus["upload"]; signers: Signer[]; versions: UploadVersion[]; reasons: string[]; comment?: string };
export interface RenewalOffer {
 id: string; contractId: string; residentIds: string[]; revision: number; status: OfferStatus;
 currentRentCents: number; currentEnd: string; respondBy: string; signBy: string;
 options: LeaseOption[]; signers: Signer[]; accepted?: LeaseOption; signing?: SigningTrack; viewedAt?: string; completedAt?: string;
}
export interface AuditEvent { id: string; offerId: string; actor: string; action: string; at: string; from: string; to: string; details?: unknown }
export type RenewalCommand =
 | { type: "publish" } | { type: "view" } | { type: "accept"; term: Term } | { type: "decline"; reason?: string }
 | { type: "chooseMethod" | "changeMethod"; method: SigningMethod }
 | { type: "requestVisit"; visit: Visit } | { type: "cancelVisit" }
 | { type: "upload"; files: UploadFile[] } | { type: "emailCorrection"; email: string }
 | { type: "emailNotReceived" } | { type: "reminder"; signerId: string } | { type: "message"; subject: string; message: string }
 | { type: "staffSent" } | { type: "staffSign" } | { type: "staffConfirmVisit" }
 | { type: "staffProposeVisit"; visit: Visit } | { type: "staffVisitSigned" }
 | { type: "staffApproveUpload" } | { type: "staffRequestChanges"; reasons: string[]; comment: string }
 | { type: "staffCountersign" } | { type: "staffReset"; offer: RenewalOffer };
export interface ActionState { status: "idle" | "success" | "error"; message?: string; errors?: Record<string,string>; seq: number; next?: string }
export const initialActionState: ActionState = { status: "idle", seq: 0 };
export interface PortalRequest { id: string; residentId: string; kind: "key" | "booking"; title: string; meta: string; status: "Pending approval"; createdAt: string; totalCents: number; keyType?: string; quantity?: number; reason?: string; spaceId?: string; date?: string; startHour?: number; hours?: number; guests?: string }
export interface Feedback { id: string; residentId?: string; rating: number; topic: string; message: string; anonymous: boolean; createdAt: string }
export interface Notification { id: string; title: string; description: string; href: string }
