import { getDataMode } from "@/lib/env";
import { dbPortalRepository } from "@/lib/portal/db-repository";

export type KeyLifecycleStatus =
  | "pending_payment"
  | "paid_pending_pickup"
  | "ready_for_pickup"
  | "picked_up"
  | "payment_not_completed"
  | "refunded";

export type BookingLifecycleStatus =
  | "requested"
  | "pending_payment"
  | "pending_approval"
  | "approved"
  | "declined"
  | "cancelled"
  | "payment_not_completed";

export type RequestLifecycleStatus =
  | KeyLifecycleStatus
  | BookingLifecycleStatus;

export interface RequestAuditEntry {
  at: string;
  type: string;
  actor: string;
  note?: string;
}

/** Cancellation and price terms copied into a booking when it is requested. */
export interface BookingQuoteCopy {
  pricingVersion: number;
  hourlyRateCents: number;
  hours: number;
  rentalCents: number;
  cleaningCents: number;
  totalCents: number;
  lateCancellationFeeCents: number;
  freeCancellationDays: number;
}

export interface PortalRequestRecord {
  id: string;
  kind: "key" | "booking";
  residentId?: string;
  /** Building ref (required by the database repository). */
  buildingId?: string;
  quote?: BookingQuoteCopy;
  paymentId?: string;
  title: string;
  meta: string;
  status: string;
  lifecycleStatus?: RequestLifecycleStatus;
  feeCents?: number;
  refundedCents?: number;
  createdAtIso: string;
  agreementVersion?: string;
  agreementAcceptedAtIso?: string;
  spaceId?: string;
  eventDateIso?: string;
  startHour?: number;
  durationHours?: number;
  guests?: string;
  keyTypeId?: string;
  quantity?: number;
  pickedUpBy?: string;
  approvalDeadlineIso?: string;
  declineReason?: string;
  audit?: RequestAuditEntry[];
}

export interface PortalFeedbackRecord {
  id: string;
  residentId?: string;
  /** Building ref of the sender (kept for anonymous feedback too, never the person). */
  buildingId?: string;
  rating: number;
  topic: string;
  message: string;
  anonymous: boolean;
  createdAtIso: string;
}

export interface PortalRepository {
  listRequests(
    kind?: "key" | "booking",
    residentId?: string
  ): Promise<readonly PortalRequestRecord[]>;
  getRequest(id: string): Promise<PortalRequestRecord | null>;
  addRequest(record: PortalRequestRecord): Promise<void>;
  updateRequest(
    id: string,
    updater: (current: PortalRequestRecord) => PortalRequestRecord
  ): Promise<PortalRequestRecord | null>;
  addFeedback(record: PortalFeedbackRecord): Promise<void>;
  reset(): Promise<void>;
}

interface GlobalPortalStore {
  requests: PortalRequestRecord[];
  feedback: PortalFeedbackRecord[];
}

const globalForPortal = globalThis as unknown as {
  __jayGroupPortalStore?: GlobalPortalStore;
};

function getPortalStore(): GlobalPortalStore {
  if (!globalForPortal.__jayGroupPortalStore) {
    globalForPortal.__jayGroupPortalStore = {
      requests: [],
      feedback: [],
    };
  }
  return globalForPortal.__jayGroupPortalStore;
}

const mockPortalRepository: PortalRepository = {
  async listRequests(kind, residentId) {
    let list = getPortalStore().requests;
    if (kind) {
      list = list.filter((r) => r.kind === kind);
    }
    if (residentId) {
      list = list.filter((r) => !r.residentId || r.residentId === residentId);
    }
    return list;
  },
  async getRequest(id) {
    return getPortalStore().requests.find((r) => r.id === id) ?? null;
  },
  async addRequest(record) {
    getPortalStore().requests.unshift(record);
  },
  async updateRequest(id, updater) {
    const store = getPortalStore();
    const index = store.requests.findIndex((r) => r.id === id);
    if (index === -1) {
      return null;
    }
    const next = updater(store.requests[index]);
    store.requests[index] = next;
    return next;
  },
  async addFeedback(record) {
    getPortalStore().feedback.unshift(record);
  },
  async reset() {
    const store = getPortalStore();
    store.requests = [];
    store.feedback = [];
  },
};

/** DATA_MODE=db → database (default); DATA_MODE=memory → in-process store (tests). */
export function getPortalRepository(): PortalRepository {
  return getDataMode() === "memory" ? mockPortalRepository : dbPortalRepository;
}
