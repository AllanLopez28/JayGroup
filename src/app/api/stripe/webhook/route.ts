import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import {
  recordChargeDispute,
  recordChargeRefunded,
  recordPaymentCanceled,
  recordPaymentFailed,
  syncCheckout,
} from "@/lib/payments/fulfillment";
import { getPaymentsMode } from "@/lib/env";
import { getPaymentGatewayAsync } from "@/lib/payments/gateway";
import { getPaymentRepository } from "@/lib/payments/repository";
import type { StripeEventLike } from "@/lib/payments/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function extractString(
  obj: Record<string, unknown>,
  key: string
): string | undefined {
  const val = obj[key];
  return typeof val === "string" && val.length > 0 ? val : undefined;
}

function extractMetadata(
  obj: Record<string, unknown>
): Record<string, unknown> | undefined {
  const meta = obj.metadata;
  if (meta && typeof meta === "object" && !Array.isArray(meta)) {
    return meta as Record<string, unknown>;
  }
  return undefined;
}

function revalidatePortalPaymentViews(): void {
  try {
    revalidatePath("/resident-portal/dashboard", "layout");
    revalidatePath("/resident-portal/dashboard");
    revalidatePath("/resident-portal/dashboard/extra-key");
    revalidatePath("/resident-portal/dashboard/amenities");
    revalidatePath("/resident-portal/dashboard/payments");
  } catch {
    // Revalidation is best-effort inside webhook handlers.
  }
}

export async function POST(req: Request): Promise<Response> {
  // Only real (sandbox) Stripe events are accepted; the mock gateway has no webhook.
  if (getPaymentsMode() !== "stripe") {
    return new NextResponse(null, { status: 404 });
  }
  const signature = req.headers.get("stripe-signature");
  if (!signature) {
    return new NextResponse(null, { status: 400 });
  }

  let rawBody: string;
  try {
    rawBody = await req.text();
  } catch {
    return new NextResponse(null, { status: 400 });
  }

  let event: StripeEventLike;
  try {
    const gateway = await getPaymentGatewayAsync();
    event = gateway.parseWebhook(rawBody, signature);
  } catch {
    // Signature verification failed: return 400 with no details.
    return new NextResponse(null, { status: 400 });
  }

  const paymentRepo = getPaymentRepository();
  let claimed = false;

  try {
    // Atomic claim in app.stripe_events: a repeated or concurrent delivery stops here.
    if (!(await paymentRepo.claimEvent(event.id, event.type))) {
      return NextResponse.json({ received: true, duplicate: true });
    }
    claimed = true;

    const obj = event.data.object;

    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded":
      case "checkout.session.expired": {
        const sessionId = extractString(obj, "id");
        if (sessionId) {
          await syncCheckout(sessionId, { stripeEventId: event.id });
        }
        break;
      }

      case "payment_intent.amount_capturable_updated": {
        const piId = extractString(obj, "id");
        const meta = extractMetadata(obj);
        const paymentId = meta ? extractString(meta, "paymentId") : undefined;

        let payment = paymentId ? await paymentRepo.get(paymentId) : null;
        if (!payment && piId) {
          payment = await paymentRepo.getByIntent(piId);
        }
        if (payment?.checkoutSessionId) {
          await syncCheckout(payment.checkoutSessionId, {
            stripeEventId: event.id,
          });
        }
        break;
      }

      case "payment_intent.payment_failed": {
        const piId = extractString(obj, "id");
        const lastError = obj.last_payment_error as
          | Record<string, unknown>
          | undefined;
        const failureCode = lastError
          ? extractString(lastError, "code")
          : undefined;
        if (piId) {
          await recordPaymentFailed(piId, event.id, failureCode);
        }
        break;
      }

      case "payment_intent.canceled": {
        const piId = extractString(obj, "id");
        if (piId) {
          const existing = await paymentRepo.getByIntent(piId);
          if (existing?.checkoutSessionId) {
            await syncCheckout(existing.checkoutSessionId, {
              stripeEventId: event.id,
            });
          } else {
            await recordPaymentCanceled(piId, event.id);
          }
        }
        break;
      }

      case "charge.refunded": {
        const piId = extractString(obj, "payment_intent");
        const amountRefunded =
          typeof obj.amount_refunded === "number" ? obj.amount_refunded : 0;
        if (piId) {
          await recordChargeRefunded(piId, amountRefunded, event.id);
        }
        break;
      }

      case "charge.dispute.created": {
        const disputeId = extractString(obj, "id") ?? event.id;
        const piId = extractString(obj, "payment_intent");
        if (piId) {
          await recordChargeDispute(piId, disputeId, event.id);
        }
        console.warn("[stripe:webhook] dispute created — flagged for review", {
          eventId: event.id,
          disputeId,
          paymentIntentId: piId,
        });
        break;
      }

      default:
        break;
    }

    revalidatePortalPaymentViews();

    return NextResponse.json({ received: true });
  } catch (err) {
    // Free the claim so Stripe can retry the event.
    if (claimed) await paymentRepo.releaseEvent(event.id).catch(() => undefined);
    console.error("[stripe:webhook] internal error processing event", {
      eventId: event.id,
      eventType: event.type,
      error: err instanceof Error ? err.name : "unknown",
    });
    return NextResponse.json(
      { error: "Webhook processing failed" },
      { status: 500 }
    );
  }
}
