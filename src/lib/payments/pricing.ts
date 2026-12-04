import { daysBetweenIso, formatDateNY, formatHour24 } from "@/lib/clock";
import { portalDemoData } from "@/lib/data/portal-demo";
import type { PortalKeyType, PortalSpace } from "@/lib/data/portal-demo";
import type { PaymentLineItem } from "@/lib/payments/types";

const nyIsoFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export interface ExtraKeyPricingResult {
  keyType: PortalKeyType;
  quantity: number;
  unitAmountCents: number;
  totalCents: number;
  lineItems: PaymentLineItem[];
}

export function priceExtraKey(
  keyTypeId: string,
  qty: number
): ExtraKeyPricingResult {
  const keyType = portalDemoData.keys.types.find((k) => k.id === keyTypeId);
  if (!keyType) {
    throw new Error(`Invalid key type: "${keyTypeId}".`);
  }

  const { minQty, maxQty, feePerKeyCents } = portalDemoData.keys;
  if (!Number.isInteger(qty) || qty < minQty || qty > maxQty) {
    throw new Error(
      `Invalid key quantity: ${qty}. Must be an integer between ${minQty} and ${maxQty}.`
    );
  }

  const totalCents = feePerKeyCents * qty;
  const lineItems: PaymentLineItem[] = [
    {
      label: `Extra key — ${keyType.label}`,
      unitAmountCents: feePerKeyCents,
      quantity: qty,
    },
  ];

  return {
    keyType,
    quantity: qty,
    unitAmountCents: feePerKeyCents,
    totalCents,
    lineItems,
  };
}

export interface BookingPricingResult {
  space: PortalSpace;
  durationHours: number;
  rentalCents: number;
  cleaningCents: number;
  totalCents: number;
  lineItems: PaymentLineItem[];
}

export function priceBooking(
  spaceId: string,
  durationHours: number,
  options?: { dateIso?: string; startHour?: number }
): BookingPricingResult {
  const space = portalDemoData.spaces.items.find((s) => s.id === spaceId);
  if (!space) {
    throw new Error(`Invalid space: "${spaceId}".`);
  }
  if (!space.pricing) {
    throw new Error(`Space "${space.name}" does not have paid pricing.`);
  }

  const { hourlyRateCents, minHours, cleaningFeeCents } = space.pricing;
  if (!Number.isInteger(durationHours) || durationHours < minHours) {
    throw new Error(
      `Invalid booking duration: ${durationHours}. Minimum is ${minHours} hours.`
    );
  }

  const rentalCents = hourlyRateCents * durationHours;
  const cleaningCents = cleaningFeeCents;
  const totalCents = rentalCents + cleaningCents;

  let rentalLabel = `${space.name} (${durationHours} hr)`;
  if (options?.dateIso && typeof options.startHour === "number") {
    const formattedDate = formatDateNY(options.dateIso, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    const timeRange = `${formatHour24(options.startHour)}–${formatHour24(
      options.startHour + durationHours
    )}`;
    rentalLabel = `${space.name} — ${formattedDate}, ${timeRange}`;
  }

  const lineItems: PaymentLineItem[] = [
    {
      label: rentalLabel,
      unitAmountCents: rentalCents,
      quantity: 1,
    },
  ];

  if (cleaningCents > 0) {
    lineItems.push({
      label: "Cleaning fee",
      unitAmountCents: cleaningCents,
      quantity: 1,
    });
  }

  return {
    space,
    durationHours,
    rentalCents,
    cleaningCents,
    totalCents,
    lineItems,
  };
}

export interface CancellationRefundResult {
  refundCents: number;
  retainedFeeCents: number;
  isFullRefund: boolean;
  daysBeforeEvent: number;
  freeCancellationDays: number;
  lateCancellationFeeCents: number;
}

export function refundForCancellation(
  booking: {
    spaceId: string;
    eventDateIso: string;
    totalCents: number;
  },
  cancelledAt: Date | string
): CancellationRefundResult {
  const space = portalDemoData.spaces.items.find(
    (s) => s.id === booking.spaceId
  );
  if (!space || !space.pricing) {
    throw new Error(
      `Cannot calculate cancellation refund for space "${booking.spaceId}".`
    );
  }
  if (!Number.isInteger(booking.totalCents) || booking.totalCents < 0) {
    throw new Error("Invalid booking totalCents.");
  }

  const { freeCancellationDays, lateCancellationFeeCents } = space.pricing;
  const cancelledIso =
    typeof cancelledAt === "string" && /^\d{4}-\d{2}-\d{2}$/.test(cancelledAt)
      ? cancelledAt
      : nyIsoFormatter.format(
          typeof cancelledAt === "string" ? new Date(cancelledAt) : cancelledAt
        );

  const daysBeforeEvent = daysBetweenIso(cancelledIso, booking.eventDateIso);

  if (daysBeforeEvent >= freeCancellationDays) {
    return {
      refundCents: booking.totalCents,
      retainedFeeCents: 0,
      isFullRefund: true,
      daysBeforeEvent,
      freeCancellationDays,
      lateCancellationFeeCents,
    };
  }

  const retainedFeeCents = Math.min(
    booking.totalCents,
    lateCancellationFeeCents
  );
  const refundCents = Math.max(0, booking.totalCents - retainedFeeCents);

  return {
    refundCents,
    retainedFeeCents,
    isFullRefund: refundCents === booking.totalCents,
    daysBeforeEvent,
    freeCancellationDays,
    lateCancellationFeeCents,
  };
}
