import { getDataMode } from "@/lib/env";
import { dbPaymentRepository } from "@/lib/payments/db-repository";
import type { PaymentRecord } from "@/lib/payments/types";

export class OptimisticConcurrencyError extends Error {
  constructor(paymentId: string, expectedVersion: number, actualVersion: number) {
    super(
      `Payment ${paymentId} version conflict: expected ${expectedVersion}, got ${actualVersion}.`
    );
    this.name = "OptimisticConcurrencyError";
  }
}

export interface PaymentRepository {
  create(record: PaymentRecord): Promise<PaymentRecord>;
  get(id: string): Promise<PaymentRecord | null>;
  getBySession(sessionId: string): Promise<PaymentRecord | null>;
  getByIntent(paymentIntentId: string): Promise<PaymentRecord | null>;
  getByRequestId(requestId: string): Promise<PaymentRecord | null>;
  update(
    id: string,
    expectedVersion: number,
    updater: (current: PaymentRecord) => PaymentRecord
  ): Promise<PaymentRecord>;
  listForResident(residentId: string): Promise<readonly PaymentRecord[]>;
  listAll(): Promise<readonly PaymentRecord[]>;
  hasProcessedEvent(eventId: string): Promise<boolean>;
  markEventProcessed(eventId: string): Promise<void>;
  /** Records a Stripe event id before processing; false when it was already claimed. */
  claimEvent(eventId: string, type: string): Promise<boolean>;
  /** Frees a claim after a processing failure so Stripe can retry. */
  releaseEvent(eventId: string): Promise<void>;
  reset(): Promise<void>;
}

interface GlobalPaymentStore {
  payments: PaymentRecord[];
  processedEvents: Set<string>;
}

const globalForPayments = globalThis as unknown as {
  __jayGroupPaymentStore?: GlobalPaymentStore;
};

function getPaymentStore(): GlobalPaymentStore {
  if (!globalForPayments.__jayGroupPaymentStore) {
    globalForPayments.__jayGroupPaymentStore = {
      payments: [],
      processedEvents: new Set<string>(),
    };
  }
  return globalForPayments.__jayGroupPaymentStore;
}

function cloneRecord(record: PaymentRecord): PaymentRecord {
  return {
    ...record,
    lineItems: record.lineItems.map((li) => ({ ...li })),
    events: record.events.map((ev) => ({
      ...ev,
      ...(ev.data ? { data: { ...ev.data } } : {}),
    })),
  };
}

export const memoryPaymentRepository: PaymentRepository = {
  async create(record) {
    const store = getPaymentStore();
    const copy = cloneRecord(record);
    store.payments.unshift(copy);
    return cloneRecord(copy);
  },

  async get(id) {
    const found = getPaymentStore().payments.find((p) => p.id === id);
    return found ? cloneRecord(found) : null;
  },

  async getBySession(sessionId) {
    const found = getPaymentStore().payments.find(
      (p) => p.checkoutSessionId === sessionId
    );
    return found ? cloneRecord(found) : null;
  },

  async getByIntent(paymentIntentId) {
    const found = getPaymentStore().payments.find(
      (p) => p.paymentIntentId === paymentIntentId
    );
    return found ? cloneRecord(found) : null;
  },

  async getByRequestId(requestId) {
    const found = getPaymentStore().payments.find(
      (p) => p.requestId === requestId
    );
    return found ? cloneRecord(found) : null;
  },

  async update(id, expectedVersion, updater) {
    const store = getPaymentStore();
    const index = store.payments.findIndex((p) => p.id === id);
    if (index === -1) {
      throw new Error(`Payment not found: ${id}`);
    }
    const current = store.payments[index];
    if (current.version !== expectedVersion) {
      throw new OptimisticConcurrencyError(
        id,
        expectedVersion,
        current.version
      );
    }
    const updated = updater(cloneRecord(current));
    const saved: PaymentRecord = {
      ...updated,
      version: current.version + 1,
      updatedAt: new Date().toISOString(),
    };
    store.payments[index] = cloneRecord(saved);
    return cloneRecord(saved);
  },

  async listForResident(residentId) {
    return getPaymentStore()
      .payments.filter((p) => p.residentId === residentId)
      .map(cloneRecord);
  },

  async listAll() {
    return getPaymentStore().payments.map(cloneRecord);
  },

  async hasProcessedEvent(eventId) {
    return getPaymentStore().processedEvents.has(eventId);
  },

  async markEventProcessed(eventId) {
    getPaymentStore().processedEvents.add(eventId);
  },

  async claimEvent(eventId) {
    const store = getPaymentStore();
    if (store.processedEvents.has(eventId)) return false;
    store.processedEvents.add(eventId);
    return true;
  },

  async releaseEvent(eventId) {
    getPaymentStore().processedEvents.delete(eventId);
  },

  async reset() {
    const store = getPaymentStore();
    store.payments = [];
    store.processedEvents.clear();
  },
};

/** DATA_MODE=db → database (default); DATA_MODE=memory → in-process store (tests). */
export function getPaymentRepository(): PaymentRepository {
  return getDataMode() === "memory" ? memoryPaymentRepository : dbPaymentRepository;
}
