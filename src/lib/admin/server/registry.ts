import "server-only";

// Whitelist of staff commands the browser may ask the server to run, with a validator per
// argument. The browser only sends ids, decisions and short free text; anything else is
// rejected before the command runs. The commands then check capability and building scope.

import * as cmd from "@/lib/admin/commands";
import type { AdminState, CommandContext, CommandResult } from "@/lib/admin/types";

type Check = (v: unknown) => boolean;

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9:_.\-]{0,79}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const id: Check = (v) => typeof v === "string" && ID_RE.test(v);
const text = (max: number): Check => (v) => typeof v === "string" && v.length <= max;
const date: Check = (v) => typeof v === "string" && DATE_RE.test(v);
const int = (min: number, max: number): Check => (v) => typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
const oneOf = (...values: readonly (string | number)[]): Check => (v) => (typeof v === "string" || typeof v === "number") && values.includes(v);
const list = (item: Check, max: number): Check => (v) => Array.isArray(v) && v.length <= max && v.every(item);

/** Plain JSON object of primitives / small arrays (the command validates the meaning). */
function plain(maxBytes: number): Check {
  const ok = (v: unknown, depth: number): boolean => {
    if (v === null || typeof v === "boolean") return true;
    if (typeof v === "number") return Number.isFinite(v);
    if (typeof v === "string") return v.length <= 1000;
    if (depth > 3) return false;
    if (Array.isArray(v)) return v.length <= 200 && v.every((x) => ok(x, depth + 1));
    if (typeof v === "object") {
      const proto = Object.getPrototypeOf(v);
      if (proto !== Object.prototype && proto !== null) return false;
      return Object.entries(v as Record<string, unknown>).every(([k, x]) => k.length <= 40 && !k.startsWith("__") && ok(x, depth + 1));
    }
    return false;
  };
  return (v) => {
    if (typeof v !== "object" || v === null || Array.isArray(v)) return false;
    try {
      return JSON.stringify(v).length <= maxBytes && ok(v, 0);
    } catch {
      return false;
    }
  };
}

const REASON = text(500);
const MESSAGE = text(1000);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyCommand = (s: AdminState, ctx: CommandContext, ...args: any[]) => CommandResult<any>;

export interface CommandSpec {
  fn: AnyCommand;
  args: Check[];
  /** Only with DEMO_MODE=true (simulations, demo clock, generated data). */
  demoOnly?: boolean;
  /** Audit entries of this command are written as actor "system". */
  system?: boolean;
  /** The last argument is an upload ticket finalized before the command runs. */
  upload?: "documents" | "agreements";
}

export const COMMANDS = {
  addResident: { fn: cmd.addResident, args: [plain(4000)] },
  importResidents: { fn: cmd.importResidents, args: [list(plain(4000), 200)] },
  editResident: { fn: cmd.editResident, args: [id, plain(1000)] },
  setPortalAccess: { fn: cmd.setPortalAccess, args: [id, oneOf("invited", "active", "disabled")] },
  resendInvite: { fn: cmd.resendInvite, args: [id] },
  messageResident: { fn: cmd.messageResident, args: [id, text(120), MESSAGE] },
  setLeaseStatus: { fn: cmd.setLeaseStatus, args: [id, oneOf("active", "notice", "moving_out", "former")] },
  toggleAutopay: { fn: cmd.toggleAutopay, args: [id] },
  editBuilding: { fn: cmd.editBuilding, args: [id, plain(1000)] },
  recordRentPayment: { fn: cmd.recordRentPayment, args: [id, plain(500)] },
  sendRentReminder: { fn: cmd.sendRentReminder, args: [id] },
  waiveLateFee: { fn: cmd.waiveLateFee, args: [id, REASON] },
  runLateFeeCheck: { fn: cmd.runLateFeeCheck, args: [] },
  refundPayment: { fn: cmd.refundPayment, args: [id, int(1, 100_000_000), REASON] },
  expireCheckout: { fn: cmd.expireCheckout, args: [id] },
  markDisputeReviewed: { fn: cmd.markDisputeReviewed, args: [id, REASON] },
  approveBooking: { fn: cmd.approveBooking, args: [id] },
  declineBooking: { fn: cmd.declineBooking, args: [id, REASON] },
  cancelBooking: { fn: cmd.cancelBooking, args: [id, REASON] },
  toggleChecklist: { fn: cmd.toggleChecklist, args: [id, text(40)] },
  addBookingNote: { fn: cmd.addBookingNote, args: [id, REASON] },
  releaseExpiredHolds: { fn: cmd.releaseExpiredHolds, args: [] },
  markKeysReady: { fn: cmd.markKeysReady, args: [id] },
  markKeysPickedUp: { fn: cmd.markKeysPickedUp, args: [id, text(80)] },
  refundKeys: { fn: cmd.refundKeys, args: [id, REASON] },
  addKeyNote: { fn: cmd.addKeyNote, args: [id, REASON] },
  createRenewalOffer: { fn: cmd.createRenewalOffer, args: [id, plain(1000)] },
  editRenewalOffer: { fn: cmd.editRenewalOffer, args: [id, plain(1000)] },
  sendRenewalReminder: { fn: cmd.sendRenewalReminder, args: [id] },
  markEsignSent: { fn: cmd.markEsignSent, args: [id] },
  resendEnvelope: { fn: cmd.resendEnvelope, args: [id] },
  recordSignature: { fn: cmd.recordSignature, args: [id] },
  confirmVisit: { fn: cmd.confirmVisit, args: [id] },
  proposeVisitTime: { fn: cmd.proposeVisitTime, args: [id, plain(300)] },
  completeVisit: { fn: cmd.completeVisit, args: [id] },
  approveUpload: { fn: cmd.approveUpload, args: [id] },
  requestChanges: { fn: cmd.requestChanges, args: [id, list(text(200), 10), REASON] },
  countersign: { fn: cmd.countersign, args: [id] },
  replyRenewalQuestion: { fn: cmd.replyRenewalQuestion, args: [id, id, MESSAGE] },
  simulateAcceptOffer: { fn: cmd.simulateAcceptOffer, args: [id, oneOf(12, 24)], demoOnly: true, system: true },
  simulateDeclineOffer: { fn: cmd.simulateDeclineOffer, args: [id, REASON], demoOnly: true, system: true },
  simulateChooseMethod: { fn: cmd.simulateChooseMethod, args: [id, oneOf("esign", "visit", "upload")], demoOnly: true, system: true },
  simulateUpload: { fn: cmd.simulateUpload, args: [id], demoOnly: true, system: true },
  uploadDocument: { fn: cmd.uploadDocument, args: [plain(2000)], upload: "documents" },
  replaceDocument: { fn: cmd.replaceDocument, args: [id, text(200), int(0, 10 * 1024 * 1024)], upload: "documents" },
  toggleDocumentVisible: { fn: cmd.toggleDocumentVisible, args: [id] },
  setDocumentFlag: { fn: cmd.setDocumentFlag, args: [id, text(60)] },
  removeDocument: { fn: cmd.removeDocument, args: [id] },
  recordDocumentDownload: { fn: cmd.recordDocumentDownload, args: [id] },
  saveAnnouncement: { fn: cmd.saveAnnouncement, args: [plain(4000), oneOf("draft", "publish")] },
  publishAnnouncementNow: { fn: cmd.publishAnnouncementNow, args: [id] },
  archiveAnnouncement: { fn: cmd.archiveAnnouncement, args: [id] },
  setFeedbackStatus: { fn: cmd.setFeedbackStatus, args: [id, oneOf("new", "in_review", "resolved", "archived")] },
  replyFeedback: { fn: cmd.replyFeedback, args: [id, MESSAGE] },
  toggleSpace: { fn: cmd.toggleSpace, args: [id] },
  addPricingVersion: { fn: cmd.addPricingVersion, args: [id, plain(1000)] },
  addAgreementVersion: { fn: cmd.addAgreementVersion, args: [id, text(200)], upload: "agreements" },
  publishAgreement: { fn: cmd.publishAgreement, args: [id, text(20)] },
  blockDate: { fn: cmd.blockDate, args: [id, date, REASON] },
  unblockDate: { fn: cmd.unblockDate, args: [id, date] },
  resendMessage: { fn: cmd.resendMessage, args: [id] },
  savePolicies: { fn: cmd.savePolicies, args: [plain(1000)] },
  inviteStaffUser: { fn: cmd.inviteStaffUser, args: [plain(1000)] },
  toggleStaffUser: { fn: cmd.toggleStaffUser, args: [id] },
  saveTemplate: { fn: cmd.saveTemplate, args: [id, text(200), text(4000)] },
  setDemoDate: { fn: cmd.setDemoDate, args: [date], demoOnly: true },
  advanceDemoClock: { fn: cmd.advanceDemoClock, args: [int(1, 31)], demoOnly: true },
  generateDemoRequests: { fn: cmd.generateDemoRequests, args: [], demoOnly: true, system: true },
  simulateDispute: { fn: cmd.simulateDispute, args: [], demoOnly: true, system: true },
} satisfies Record<string, CommandSpec>;

export type CommandName = keyof typeof COMMANDS;

/** Arguments of a command after (state, ctx); upload commands take a ticket last. */
type Rest<F> = F extends (s: AdminState, ctx: CommandContext, ...args: infer A) => unknown ? A : never;
export type CommandArgs<K extends CommandName> = (typeof COMMANDS)[K] extends { upload: string }
  ? [...Rest<(typeof COMMANDS)[K]["fn"]>, ticket: string]
  : Rest<(typeof COMMANDS)[K]["fn"]>;

export function isCommandName(name: unknown): name is CommandName {
  return typeof name === "string" && Object.prototype.hasOwnProperty.call(COMMANDS, name);
}

export function validArgs(spec: CommandSpec, args: unknown): args is unknown[] {
  if (!Array.isArray(args)) return false;
  const expected = spec.args.length + (spec.upload ? 1 : 0);
  if (args.length !== expected) return false;
  return spec.args.every((check, i) => check(args[i]));
}
