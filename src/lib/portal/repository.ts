export type KeyLifecycleStatus =
  | "pending_payment"
  | "paid_pending_pickup"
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

export interface PortalRequestRecord {
  id: string;
  kind: "key" | "booking";
  residentId?: string;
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
  approvalDeadlineIso?: string;
  declineReason?: string;
  audit?: RequestAuditEntry[];
}

export interface PortalFeedbackRecord {
  id: string;
  residentId?: string;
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

export function getPortalRepository(): PortalRepository {
  const mode = process.env.RENEWALS_REPO ?? "mock";
  if (mode === "mock") {
    return mockPortalRepository;
  }
  throw new Error(`Unsupported portal repository adapter: ${mode}`);
}
