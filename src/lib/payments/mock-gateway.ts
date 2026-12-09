import { randomUUID } from "node:crypto";
import type {
  CheckoutSnapshot,
  PaymentRecord,
  StripeEventLike,
} from "@/lib/payments/types";
import { getMockSessionStore } from "@/lib/payments/mock-store";

export interface CreateCheckoutInput {
  payment: PaymentRecord;
  customerEmail?: string;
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

function store() {
  return getMockSessionStore();
}

export async function getMockCheckoutSession(
  sessionId: string
): Promise<MockCheckoutSessionState | null> {
  return store().get(sessionId);
}

export async function completeMockCheckoutSession(
  sessionId: string,
  outcome: "pay" | "decline" | "cancel",
  now: Date = new Date()
): Promise<{ redirectPath: string; state: MockCheckoutSessionState }> {
  const state = await store().get(sessionId);
  if (!state) {
    throw new Error("Mock checkout session not found.");
  }
  if (state.sessionStatus !== "open") {
    throw new Error("This mock checkout session is already closed.");
  }

  if (outcome === "pay") {
    state.sessionStatus = "complete";
    state.cardBrand = "visa";
    state.cardLast4 = "4242";
    if (state.manualCapture) {
      state.paymentStatus = "unpaid";
      state.paymentIntentStatus = "requires_capture";
      // Standard card authorization hold lasts 7 days.
      state.captureBefore = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
    } else {
      state.paymentStatus = "paid";
      state.paymentIntentStatus = "succeeded";
    }
    await store().save(state);
    return {
      redirectPath: `${state.successPath}?checkout=success&session_id=${encodeURIComponent(sessionId)}`,
      state,
    };
  }

  if (outcome === "decline") {
    state.paymentIntentStatus = "requires_payment_method";
    await store().save(state);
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

export async function resetMockGatewayStore(): Promise<void> {
  await store().clear();
}

/** Seeded demo payments have no simulated session: gateway calls on them just succeed. */
async function intentState(paymentIntentId: string): Promise<MockCheckoutSessionState | null> {
  return store().getByIntent(paymentIntentId);
}

export class MockGateway implements PaymentGateway {
  async createCheckout(
    input: CreateCheckoutInput
  ): Promise<CreateCheckoutResult> {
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

    await store().save(state);

    return {
      url: `/resident-portal/dashboard/checkout/mock?session=${encodeURIComponent(sessionId)}`,
      sessionId,
      expiresAt,
    };
  }

  async retrieveCheckout(sessionId: string): Promise<CheckoutSnapshot> {
    const state = await store().get(sessionId);
    if (!state) {
      throw new Error("Mock checkout session not found.");
    }

    if (
      state.sessionStatus === "open" &&
      new Date(state.expiresAt).getTime() <= Date.now()
    ) {
      state.sessionStatus = "expired";
      await store().save(state);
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
    const state = await intentState(paymentIntentId);
    if (!state) return;
    if (state.paymentIntentStatus !== "requires_capture") {
      throw new Error("This card hold cannot be captured.");
    }
    state.paymentIntentStatus = "succeeded";
    state.paymentStatus = "paid";
    await store().save(state);
  }

  async cancelAuthorization(paymentIntentId: string): Promise<void> {
    const state = await intentState(paymentIntentId);
    if (!state) return;
    state.paymentIntentStatus = "canceled";
    await store().save(state);
  }

  async refund(paymentIntentId: string, amountCents: number): Promise<void> {
    if (amountCents <= 0) {
      throw new Error("Invalid mock refund amount.");
    }
    const state = await intentState(paymentIntentId);
    if (!state) return;
    if (state.amountRefundedCents + amountCents > state.amountCents) {
      throw new Error("Invalid mock refund amount.");
    }
    state.amountRefundedCents += amountCents;
    await store().save(state);
  }

  async expireCheckout(sessionId: string): Promise<void> {
    const state = await store().get(sessionId);
    if (state && state.sessionStatus === "open") {
      state.sessionStatus = "expired";
      await store().save(state);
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
