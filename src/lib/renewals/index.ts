import { getDataMode, isDemoMode } from "@/lib/env";
import { dbRenewalRepository, outboxNotificationService, storageFileStorage } from "@/lib/renewals/db";
import {
  createInitialRenewalOffer,
} from "@/lib/data/renewals-demo";
import type { AuditEvent, RenewalOffer } from "@/lib/renewals/types";

export interface RenewalRepository {
  getOffer(leaseId: string): Promise<RenewalOffer>;
  saveOfferWithAudit(offer: RenewalOffer, audit: AuditEvent): Promise<void>;
  saveOfferDirect(offer: RenewalOffer): Promise<void>;
  getAuditLog(offerId: string): Promise<readonly AuditEvent[]>;
  reset(): Promise<RenewalOffer>;
}

export interface FileStorage {
  put(id: string, name: string, mimeType: string, bytes: Uint8Array): Promise<void>;
  get(id: string): Promise<{ name: string; mimeType: string; bytes: Uint8Array } | null>;
  clear(): Promise<void>;
}

export interface NotificationMessage {
  id: string;
  to: string;
  subject: string;
  body: string;
  sentAtIso: string;
}

export interface NotificationService {
  send(to: string, subject: string, body: string): Promise<void>;
  listOutbox(): Promise<readonly NotificationMessage[]>;
}

export interface LeaseDocumentService {
  generateDemoPdf(title: string, subtitle: string): Uint8Array;
}

interface GlobalRenewalStore {
  offer: RenewalOffer;
  audits: AuditEvent[];
  files: Map<string, { name: string; mimeType: string; bytes: Uint8Array }>;
  outbox: NotificationMessage[];
}

const globalForRenewals = globalThis as unknown as {
  __jayGroupRenewalStore?: GlobalRenewalStore;
};

function getStore(): GlobalRenewalStore {
  if (!globalForRenewals.__jayGroupRenewalStore) {
    globalForRenewals.__jayGroupRenewalStore = {
      offer: createInitialRenewalOffer(),
      audits: [],
      files: new Map(),
      outbox: [],
    };
  }
  return globalForRenewals.__jayGroupRenewalStore;
}

const mockRenewalRepository: RenewalRepository = {
  async getOffer(leaseId: string): Promise<RenewalOffer> {
    const store = getStore();
    if (leaseId !== store.offer.leaseId) {
      throw new Error("Unauthorized lease access");
    }
    return store.offer;
  },
  async saveOfferWithAudit(offer: RenewalOffer, audit: AuditEvent): Promise<void> {
    const store = getStore();
    store.offer = offer;
    store.audits.push(audit);
  },
  async saveOfferDirect(offer: RenewalOffer): Promise<void> {
    const store = getStore();
    store.offer = offer;
  },
  async getAuditLog(offerId: string): Promise<readonly AuditEvent[]> {
    return getStore().audits.filter((a) => a.offerId === offerId);
  },
  async reset(): Promise<RenewalOffer> {
    const store = getStore();
    store.offer = createInitialRenewalOffer();
    store.audits = [];
    store.files.clear();
    return store.offer;
  },
};

const memoryFileStorage: FileStorage = {
  async put(id, name, mimeType, bytes) {
    getStore().files.set(id, { name, mimeType, bytes });
  },
  async get(id) {
    return getStore().files.get(id) ?? null;
  },
  async clear() {
    getStore().files.clear();
  },
};

const mockNotificationService: NotificationService = {
  async send(to, subject, body) {
    const msg: NotificationMessage = {
      id: crypto.randomUUID(),
      to,
      subject,
      body,
      sentAtIso: new Date().toISOString(),
    };
    getStore().outbox.push(msg);
  },
  async listOutbox() {
    return getStore().outbox;
  },
};


export function getRenewalRepository(): RenewalRepository {
  return getDataMode() === "memory" ? mockRenewalRepository : dbRenewalRepository;
}

export function getFileStorage(): FileStorage {
  return getDataMode() === "memory" ? memoryFileStorage : storageFileStorage;
}

export function getNotificationService(): NotificationService {
  return getDataMode() === "memory" ? mockNotificationService : outboxNotificationService;
}

/** Resident-side stage jumps: in-memory demo only; staff drive stages from the admin panel. */
export function isDemoPanelEnabled(): boolean {
  return getDataMode() === "memory" && isDemoMode();
}
