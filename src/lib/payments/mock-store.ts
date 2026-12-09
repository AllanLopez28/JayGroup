// Where the simulated Checkout sessions live: app.mock_checkout_sessions with the
// database, a process map in memory mode (tests). Never a real card or payment.

import "server-only";

import { getDataMode } from "@/lib/env";
import type { MockCheckoutSessionState } from "@/lib/payments/mock-gateway";
import { dbMockSessionStore } from "@/lib/payments/mock-store-db";

export interface MockSessionStore {
  get(sessionId: string): Promise<MockCheckoutSessionState | null>;
  getByIntent(paymentIntentId: string): Promise<MockCheckoutSessionState | null>;
  save(state: MockCheckoutSessionState): Promise<void>;
  clear(): Promise<void>;
}

const g = globalThis as unknown as { __jgMockSessions?: Map<string, MockCheckoutSessionState> };

function map(): Map<string, MockCheckoutSessionState> {
  if (!g.__jgMockSessions) g.__jgMockSessions = new Map();
  return g.__jgMockSessions;
}

const clone = (s: MockCheckoutSessionState): MockCheckoutSessionState => ({ ...s, lineItems: s.lineItems.map((li) => ({ ...li })) });

export const memoryMockSessionStore: MockSessionStore = {
  async get(id) {
    const s = map().get(id);
    return s ? clone(s) : null;
  },
  async getByIntent(pi) {
    for (const s of map().values()) if (s.paymentIntentId === pi) return clone(s);
    return null;
  },
  async save(state) {
    map().set(state.sessionId, clone(state));
  },
  async clear() {
    map().clear();
  },
};

let override: MockSessionStore | null = null;

/** Tests and the db layer can swap the store. */
export function setMockSessionStore(store: MockSessionStore | null): void {
  override = store;
}

export function getMockSessionStore(): MockSessionStore {
  return override ?? (getDataMode() === "memory" ? memoryMockSessionStore : dbMockSessionStore);
}
