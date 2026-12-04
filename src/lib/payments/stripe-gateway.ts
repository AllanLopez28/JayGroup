import "server-only";
import type Stripe from "stripe";
import { getPaymentsEnv } from "@/lib/env";
import type {
  CreateCheckoutInput,
  CreateCheckoutResult,
  PaymentGateway,
} from "@/lib/payments/mock-gateway";
import { getStripeClient } from "@/lib/payments/stripe";
import type { CheckoutSnapshot, StripeEventLike } from "@/lib/payments/types";

// Brand hex tokens mirrored from src/app/globals.css
const PORTAL_NAVY_HEX = "#16244b"; // --color-navy
const PORTAL_BG_HEX = "#ffffff"; // --color-portal-card

const CHECKOUT_EXPIRY_SECONDS = 31 * 60; // >= 30 minutes required by Stripe

export class StripeGateway implements PaymentGateway {
  async createCheckout(
    input: CreateCheckoutInput
  ): Promise<CreateCheckoutResult> {
    const env = getPaymentsEnv();
    const stripe = getStripeClient();
    const { payment, customerEmail, manualCapture, successPath, cancelPath } =
      input;

    const expiresAtUnix =
      Math.floor(Date.now() / 1000) + CHECKOUT_EXPIRY_SECONDS;

    const metadata = {
      paymentId: payment.id,
      purpose: payment.purpose,
      requestId: payment.requestId,
      residentId: payment.residentId,
      unit: payment.unitLabel,
    };

    const description =
      payment.purpose === "extra_key"
        ? `Extra key request — ${payment.unitLabel}`
        : `Space reservation — ${payment.unitLabel}`;

    const submitMessage =
      payment.purpose === "extra_key"
        ? "Your key will be ready for pickup after payment."
        : "Your card is only charged if The Fleet approves your reservation.";

    // TODO(client): confirm whether display_name should be "The Jay Group" or the building name ("The Fleet Brooklyn").
    const brandingSettings: Stripe.Checkout.SessionCreateParams.BrandingSettings =
      {
        display_name: "The Jay Group",
        button_color: PORTAL_NAVY_HEX,
        background_color: PORTAL_BG_HEX,
        border_style: "rounded",
        font_family: "inter",
        ...(env.stripeBrandLogoFile
          ? { logo: { type: "file", file: env.stripeBrandLogoFile } }
          : {}),
        ...(env.stripeBrandIconFile
          ? { icon: { type: "file", file: env.stripeBrandIconFile } }
          : {}),
      };

    const session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        line_items: payment.lineItems.map((item) => ({
          quantity: item.quantity,
          price_data: {
            currency: payment.currency,
            unit_amount: item.unitAmountCents,
            product_data: {
              name: item.label,
            },
          },
        })),
        customer_email: customerEmail,
        client_reference_id: payment.id,
        metadata,
        payment_intent_data: {
          metadata,
          description,
          ...(manualCapture ? { capture_method: "manual" } : {}),
        },
        expires_at: expiresAtUnix,
        locale: "en",
        success_url: `${env.appUrl}${successPath}?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${env.appUrl}${cancelPath}?checkout=cancelled&payment=${encodeURIComponent(payment.id)}`,
        branding_settings: brandingSettings,
        custom_text: {
          submit: {
            message: submitMessage,
          },
        },
      },
      {
        idempotencyKey: input.idempotencyKey,
      }
    );

    if (!session.url) {
      throw new Error(`Stripe Checkout session ${session.id} returned no URL.`);
    }

    return {
      url: session.url,
      sessionId: session.id,
      expiresAt: new Date(session.expires_at * 1000).toISOString(),
    };
  }

  async retrieveCheckout(sessionId: string): Promise<CheckoutSnapshot> {
    const stripe = getStripeClient();
    const session = await stripe.checkout.sessions.retrieve(sessionId, {
      expand: ["payment_intent.latest_charge"],
    });

    const pi =
      session.payment_intent && typeof session.payment_intent === "object"
        ? session.payment_intent
        : null;

    const latestCharge =
      pi && pi.latest_charge && typeof pi.latest_charge === "object"
        ? pi.latest_charge
        : null;

    const cardDetails = latestCharge?.payment_method_details?.card ?? null;
    const captureBeforeUnix = cardDetails?.capture_before ?? null;

    return {
      sessionId: session.id,
      paymentId: session.metadata?.paymentId ?? session.client_reference_id ?? undefined,
      sessionStatus: (session.status ?? "open") as CheckoutSnapshot["sessionStatus"],
      paymentStatus: session.payment_status as CheckoutSnapshot["paymentStatus"],
      paymentIntentId:
        typeof session.payment_intent === "string"
          ? session.payment_intent
          : pi?.id,
      paymentIntentStatus: pi?.status,
      captureBefore:
        typeof captureBeforeUnix === "number"
          ? new Date(captureBeforeUnix * 1000).toISOString()
          : undefined,
      amountRefundedCents: latestCharge?.amount_refunded ?? undefined,
      cardBrand: cardDetails?.brand ?? undefined,
      cardLast4: cardDetails?.last4 ?? undefined,
      expiresAt: session.expires_at
        ? new Date(session.expires_at * 1000).toISOString()
        : undefined,
    };
  }

  async capture(
    paymentIntentId: string,
    idempotencyKey: string
  ): Promise<void> {
    const stripe = getStripeClient();
    await stripe.paymentIntents.capture(
      paymentIntentId,
      {},
      { idempotencyKey }
    );
  }

  async cancelAuthorization(
    paymentIntentId: string,
    idempotencyKey: string
  ): Promise<void> {
    const stripe = getStripeClient();
    await stripe.paymentIntents.cancel(
      paymentIntentId,
      { cancellation_reason: "requested_by_customer" },
      { idempotencyKey }
    );
  }

  async refund(
    paymentIntentId: string,
    amountCents: number,
    idempotencyKey: string
  ): Promise<void> {
    const stripe = getStripeClient();
    await stripe.refunds.create(
      {
        payment_intent: paymentIntentId,
        amount: amountCents,
      },
      { idempotencyKey }
    );
  }

  async expireCheckout(sessionId: string): Promise<void> {
    const stripe = getStripeClient();
    await stripe.checkout.sessions.expire(sessionId);
  }

  parseWebhook(rawBody: string, signature: string): StripeEventLike {
    const env = getPaymentsEnv();
    if (!env.stripeWebhookSecret) {
      throw new Error("STRIPE_WEBHOOK_SECRET is not configured.");
    }
    const stripe = getStripeClient();
    const event = stripe.webhooks.constructEvent(
      rawBody,
      signature,
      env.stripeWebhookSecret
    );
    return {
      id: event.id,
      type: event.type,
      data: {
        object: event.data.object as unknown as Record<string, unknown>,
      },
    };
  }
}
