export interface PortalRequestRecord {
  id: string;
  kind: "key" | "booking";
  title: string;
  meta: string;
  status: string;
  feeCents?: number;
  createdAtIso: string;
  agreementVersion?: string;
  agreementAcceptedAtIso?: string;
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
  listRequests(kind?: "key" | "booking"): Promise<readonly PortalRequestRecord[]>;
  addRequest(record: PortalRequestRecord): Promise<void>;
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
  async listRequests(kind) {
    const all = getPortalStore().requests;
    return kind ? all.filter((r) => r.kind === kind) : all;
  },
  async addRequest(record) {
    getPortalStore().requests.unshift(record);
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
