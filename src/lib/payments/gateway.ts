import { getPaymentsEnv } from "@/lib/env";
import { MockGateway } from "@/lib/payments/mock-gateway";
import type {
  CreateCheckoutInput,
  CreateCheckoutResult,
  PaymentGateway,
} from "@/lib/payments/mock-gateway";
import type { CheckoutSnapshot, StripeEventLike } from "@/lib/payments/types";

export type { CreateCheckoutInput, CreateCheckoutResult, PaymentGateway };
export { MockGateway };

const mockGatewayInstance = new MockGateway();

let cachedStripeGateway: PaymentGateway | null = null;

async function loadStripeGateway(): Promise<PaymentGateway> {
  if (!cachedStripeGateway) {
    const mod = await import("@/lib/payments/stripe-gateway");
    cachedStripeGateway = new mod.StripeGateway();
  }
  return cachedStripeGateway;
}

const lazyStripeGateway: PaymentGateway = {
  async createCheckout(input: CreateCheckoutInput): Promise<CreateCheckoutResult> {
    const gw = await loadStripeGateway();
    return gw.createCheckout(input);
  },
  async retrieveCheckout(sessionId: string): Promise<CheckoutSnapshot> {
    const gw = await loadStripeGateway();
    return gw.retrieveCheckout(sessionId);
  },
  async capture(paymentIntentId: string, idempotencyKey: string): Promise<void> {
    const gw = await loadStripeGateway();
    return gw.capture(paymentIntentId, idempotencyKey);
  },
  async cancelAuthorization(
    paymentIntentId: string,
    idempotencyKey: string
  ): Promise<void> {
    const gw = await loadStripeGateway();
    return gw.cancelAuthorization(paymentIntentId, idempotencyKey);
  },
  async refund(
    paymentIntentId: string,
    amountCents: number,
    idempotencyKey: string
  ): Promise<void> {
    const gw = await loadStripeGateway();
    return gw.refund(paymentIntentId, amountCents, idempotencyKey);
  },
  async expireCheckout(sessionId: string): Promise<void> {
    const gw = await loadStripeGateway();
    return gw.expireCheckout(sessionId);
  },
  parseWebhook(rawBody: string, signature: string): StripeEventLike {
    if (!cachedStripeGateway) {
      throw new Error(
        "Stripe webhook gateway not initialized. Call getPaymentGatewayAsync() in the webhook route."
      );
    }
    return cachedStripeGateway.parseWebhook(rawBody, signature);
  },
};

export function getPaymentGateway(): PaymentGateway {
  const { paymentsMode } = getPaymentsEnv();
  return paymentsMode === "stripe" ? lazyStripeGateway : mockGatewayInstance;
}

export async function getPaymentGatewayAsync(): Promise<PaymentGateway> {
  const { paymentsMode } = getPaymentsEnv();
  if (paymentsMode === "stripe") {
    return loadStripeGateway();
  }
  return mockGatewayInstance;
}
