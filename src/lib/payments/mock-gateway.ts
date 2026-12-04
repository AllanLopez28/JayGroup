import { randomUUID } from "node:crypto";
import type {
  CheckoutSnapshot,
  PaymentRecord,
  StripeEventLike,
} from "@/lib/payments/types";

export interface CreateCheckoutInput {
  payment: PaymentRecord;
  customerEmail: string;
  manualCapture: boolean;
  successPath: string;
  cancelPath: string;
  idempotencyKey: string;
}

export interface CreateCheckoutResult {
  url: string;
  sessionId: string;
  expiresAt: string;
}

export interface PaymentGateway {
  createCheckout(input: CreateCheckoutInput): Promise<CreateCheckoutResult>;
  retrieveCheckout(sessionId: string): Promise<CheckoutSnapshot>;
  capture(paymentIntentId: string, idempotencyKey: string): Promise<void>;
  cancelAuthorization(
    paymentIntentId: string,
    idempotencyKey: string
  ): Promise<void>;
  refund(
    paymentIntentId: string,
    amountCents: number,
    idempotencyKey: string
  ): Promise<void>;
  expireCheckout(sessionId: string): Promise<void>;
  parseWebhook(rawBody: string, signature: string): StripeEventLike;
}

export interface MockCheckoutSessionState {
  sessionId: string;
  paymentId: string;
  paymentIntentId: string;
  purpose: PaymentRecord["purpose"];
  manualCapture: boolean;
  amountCents: number;
  lineItems: PaymentRecord["lineItems"];
  unitLabel: string;
  successPath: string;
  cancelPath: string;
  sessionStatus: "open" | "complete" | "expired";
  paymentStatus: "paid" | "unpaid" | "no_payment_required";
  paymentIntentStatus: string;
  captureBefore?: string;
  amountRefundedCents: number;
  cardBrand?: string;
  cardLast4?: string;
  expiresAt: string;
}

interface GlobalMockGatewayStore {
  sessions: Map<string, MockCheckoutSessionState>;
  intentToSession: Map<string, string>;
}

const globalForMockGateway = globalThis as unknown as {
  __jayGroupMockGatewayStore?: GlobalMockGatewayStore;
};

function getMockStore(): GlobalMockGatewayStore {
  if (!globalForMockGateway.__jayGroupMockGatewayStore) {
    globalForMockGateway.__jayGroupMockGatewayStore = {
      sessions: new Map(),
      intentToSession: new Map(),
    };
  }
  return globalForMockGateway.__jayGroupMockGatewayStore;
}

export function getMockCheckoutSession(
  sessionId: string
): MockCheckoutSessionState | null {
  return getMockStore().sessions.get(sessionId) ?? null;
}

export function completeMockCheckoutSession(
  sessionId: string,
  outcome: "pay" | "decline" | "cancel"
): { redirectPath: string; state: MockCheckoutSessionState } {
  const store = getMockStore();
  const state = store.sessions.get(sessionId);
  if (!state) {
    throw new Error(`Mock checkout session not found: ${sessionId}`);
  }

  if (outcome === "pay") {
    state.sessionStatus = "complete";
    state.cardBrand = "visa";
    state.cardLast4 = "4242";
    if (state.manualCapture) {
      state.paymentStatus = "unpaid";
      state.paymentIntentStatus = "requires_capture";
      // Standard card authorization hold lasts 7 days.
      state.captureBefore = new Date(
        Date.now() + 7 * 24 * 60 * 60 * 1000
      ).toISOString();
    } else {
      state.paymentStatus = "paid";
      state.paymentIntentStatus = "succeeded";
    }
    return {
      redirectPath: `${state.successPath}?checkout=success&session_id=${encodeURIComponent(sessionId)}`,
      state,
    };
  }

  if (outcome === "decline") {
    state.paymentIntentStatus = "requires_payment_method";
    return {
      redirectPath: `${state.cancelPath}?checkout=cancelled&payment=${encodeURIComponent(state.paymentId)}&declined=1`,
      state,
    };
  }

  return {
    redirectPath: `${state.cancelPath}?checkout=cancelled&payment=${encodeURIComponent(state.paymentId)}`,
    state,
  };
}

export function resetMockGatewayStore(): void {
  const store = getMockStore();
  store.sessions.clear();
  store.intentToSession.clear();
}

export class MockGateway implements PaymentGateway {
  async createCheckout(
    input: CreateCheckoutInput
  ): Promise<CreateCheckoutResult> {
    const store = getMockStore();
    const sessionId = `cs_mock_${randomUUID().replace(/-/g, "")}`;
    const paymentIntentId = `pi_mock_${randomUUID().replace(/-/g, "")}`;
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();

    const state: MockCheckoutSessionState = {
      sessionId,
      paymentId: input.payment.id,
      paymentIntentId,
      purpose: input.payment.purpose,
      manualCapture: input.manualCapture,
      amountCents: input.payment.amountCents,
      lineItems: input.payment.lineItems.map((item) => ({ ...item })),
      unitLabel: input.payment.unitLabel,
      successPath: input.successPath,
      cancelPath: input.cancelPath,
      sessionStatus: "open",
      paymentStatus: "unpaid",
      paymentIntentStatus: "requires_payment_method",
      amountRefundedCents: 0,
      expiresAt,
    };

    store.sessions.set(sessionId, state);
    store.intentToSession.set(paymentIntentId, sessionId);

    return {
      url: `/resident-portal/dashboard/checkout/mock?session=${encodeURIComponent(sessionId)}`,
      sessionId,
      expiresAt,
    };
  }

  async retrieveCheckout(sessionId: string): Promise<CheckoutSnapshot> {
    const state = getMockStore().sessions.get(sessionId);
    if (!state) {
      throw new Error(`Mock checkout session not found: ${sessionId}`);
    }

    if (
      state.sessionStatus === "open" &&
      new Date(state.expiresAt).getTime() <= Date.now()
    ) {
      state.sessionStatus = "expired";
    }

    return {
      sessionId: state.sessionId,
      paymentId: state.paymentId,
      sessionStatus: state.sessionStatus,
      paymentStatus: state.paymentStatus,
      paymentIntentId: state.paymentIntentId,
      paymentIntentStatus: state.paymentIntentStatus,
      captureBefore: state.captureBefore,
      amountRefundedCents: state.amountRefundedCents,
      cardBrand: state.cardBrand,
      cardLast4: state.cardLast4,
      expiresAt: state.expiresAt,
    };
  }

  async capture(paymentIntentId: string): Promise<void> {
    const store = getMockStore();
    const sessionId = store.intentToSession.get(paymentIntentId);
    const state = sessionId ? store.sessions.get(sessionId) : undefined;
    if (!state) {
      throw new Error(`Mock PaymentIntent not found: ${paymentIntentId}`);
    }
    if (state.paymentIntentStatus !== "requires_capture") {
      throw new Error(
        `Mock PaymentIntent ${paymentIntentId} cannot be captured in status ${state.paymentIntentStatus}.`
      );
    }
    state.paymentIntentStatus = "succeeded";
    state.paymentStatus = "paid";
  }

  async cancelAuthorization(paymentIntentId: string): Promise<void> {
    const store = getMockStore();
    const sessionId = store.intentToSession.get(paymentIntentId);
    const state = sessionId ? store.sessions.get(sessionId) : undefined;
    if (!state) {
      throw new Error(`Mock PaymentIntent not found: ${paymentIntentId}`);
    }
    state.paymentIntentStatus = "canceled";
  }

  async refund(paymentIntentId: string, amountCents: number): Promise<void> {
    const store = getMockStore();
    const sessionId = store.intentToSession.get(paymentIntentId);
    const state = sessionId ? store.sessions.get(sessionId) : undefined;
    if (!state) {
      throw new Error(`Mock PaymentIntent not found: ${paymentIntentId}`);
    }
    if (amountCents <= 0 || state.amountRefundedCents + amountCents > state.amountCents) {
      throw new Error("Invalid mock refund amount.");
    }
    state.amountRefundedCents += amountCents;
  }

  async expireCheckout(sessionId: string): Promise<void> {
    const state = getMockStore().sessions.get(sessionId);
    if (state && state.sessionStatus === "open") {
      state.sessionStatus = "expired";
    }
  }

  parseWebhook(rawBody: string, signature: string): StripeEventLike {
    if (!signature) {
      throw new Error("Missing mock webhook signature.");
    }
    const parsed = JSON.parse(rawBody) as StripeEventLike;
    if (!parsed || typeof parsed.id !== "string" || typeof parsed.type !== "string") {
      throw new Error("Invalid mock webhook payload.");
    }
    return parsed;
  }
}
