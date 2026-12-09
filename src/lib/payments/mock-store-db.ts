import "server-only";

import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import * as t from "@/lib/db/schema";
import type { MockCheckoutSessionState } from "@/lib/payments/mock-gateway";
import type { MockSessionStore } from "@/lib/payments/mock-store";

const asState = (v: unknown) => v as MockCheckoutSessionState;

export const dbMockSessionStore: MockSessionStore = {
  async get(id) {
    const [row] = await getDb().select().from(t.mockCheckoutSessions).where(eq(t.mockCheckoutSessions.sessionId, id));
    return row ? asState(row.state) : null;
  },
  async getByIntent(pi) {
    const [row] = await getDb().select().from(t.mockCheckoutSessions).where(eq(t.mockCheckoutSessions.paymentIntentId, pi));
    return row ? asState(row.state) : null;
  },
  async save(state) {
    const value = state as unknown as Record<string, unknown>;
    await getDb()
      .insert(t.mockCheckoutSessions)
      .values({ sessionId: state.sessionId, paymentIntentId: state.paymentIntentId, state: value, updatedAt: new Date() })
      .onConflictDoUpdate({ target: t.mockCheckoutSessions.sessionId, set: { state: value, updatedAt: new Date() } });
  },
  async clear() {
    await getDb().delete(t.mockCheckoutSessions);
  },
};
