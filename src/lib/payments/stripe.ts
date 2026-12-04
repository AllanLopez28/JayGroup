import "server-only";
import Stripe from "stripe";
import { getPaymentsEnv } from "@/lib/env";

export const STRIPE_API_VERSION = "2026-11-18.endive" as const;

const globalForStripe = globalThis as unknown as {
  __jayGroupStripeClient?: Stripe;
  __jayGroupStripeKeyFingerprint?: string;
};

function fingerprint(secret: string): string {
  // Never store or expose raw key in logs; simple non-reversible length + suffix marker for cache invalidation.
  return `${secret.length}:${secret.slice(-4)}`;
}

export function getStripeClient(): Stripe {
  const env = getPaymentsEnv();
  if (!env.stripeSecretKey) {
    throw new Error(
      "Stripe client unavailable: STRIPE_SECRET_KEY is not configured."
    );
  }

  const fp = fingerprint(env.stripeSecretKey);
  if (
    !globalForStripe.__jayGroupStripeClient ||
    globalForStripe.__jayGroupStripeKeyFingerprint !== fp
  ) {
    globalForStripe.__jayGroupStripeClient = new Stripe(env.stripeSecretKey, {
      apiVersion: STRIPE_API_VERSION,
      appInfo: {
        name: "JayGroup Resident Portal",
      },
    });
    globalForStripe.__jayGroupStripeKeyFingerprint = fp;
  }

  return globalForStripe.__jayGroupStripeClient;
}
