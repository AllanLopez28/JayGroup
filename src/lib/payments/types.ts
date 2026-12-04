export type PaymentPurpose = "extra_key" | "space_booking";

export type PaymentStatus =
  | "pending_payment" // sesión creada, esperando pago
  | "paid" // cobrado (llave)
  | "authorized" // retenido, esperando aprobación (reserva)
  | "captured" // reserva aprobada y cobrada
  | "released" // retención liberada (rechazo, cancelación o vencimiento)
  | "expired" // la sesión de Checkout venció sin pago
  | "failed"
  | "refunded"
  | "partially_refunded";

export interface PaymentLineItem {
  label: string;
  unitAmountCents: number;
  quantity: number;
}

export interface PaymentEvent {
  at: string;
  type: string;
  stripeEventId?: string;
  data?: Record<string, unknown>;
}

export interface PaymentRecord {
  id: string;
  purpose: PaymentPurpose;
  requestId: string;
  residentId: string;
  unitLabel: string;
  amountCents: number;
  currency: "usd";
  lineItems: PaymentLineItem[];
  status: PaymentStatus;
  checkoutSessionId?: string;
  checkoutUrl?: string;
  checkoutExpiresAt?: string;
  paymentIntentId?: string;
  captureBefore?: string; // de charge.payment_method_details.card.capture_before
  approvalDeadline?: string;
  cardBrand?: string;
  cardLast4?: string;
  disputeId?: string;
  needsReview?: boolean;
  refundedCents: number;
  version: number;
  createdAt: string;
  updatedAt: string;
  events: PaymentEvent[];
}

export interface CheckoutSnapshot {
  sessionId: string;
  paymentId?: string;
  sessionStatus: "open" | "complete" | "expired";
  paymentStatus: "paid" | "unpaid" | "no_payment_required";
  paymentIntentId?: string;
  paymentIntentStatus?: string;
  captureBefore?: string;
  amountRefundedCents?: number;
  cardBrand?: string;
  cardLast4?: string;
  expiresAt?: string;
}

export interface StripeEventLike {
  id: string;
  type: string;
  data: {
    object: Record<string, unknown>;
  };
}
