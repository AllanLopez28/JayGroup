import { formatDateNY, formatHour24 } from "@/lib/clock";
import { portalUiContent } from "@/lib/data/portal-demo";
import type { PortalKeyType, PortalSpace } from "@/lib/data/portal-demo";
import { currentPricing } from "@/lib/admin/selectors";
import type { AdminState } from "@/lib/admin/types";
import type { PaymentLineItem } from "@/lib/payments/types";

/** Prices in force for one building, read from the database state (never hardcoded). */
export interface PricingCatalog {
  keys: {
    types: readonly PortalKeyType[];
    minQty: number;
    maxQty: number;
    feePerKeyCents: number;
  };
  spaces: readonly PortalSpace[];
}

/** Builds the catalog from the canonical state: key policy + current space price versions. */
export function pricingCatalogFromState(state: AdminState, buildingId: string): PricingCatalog {
  return {
    keys: {
      types: portalUiContent.keys.types,
      minQty: portalUiContent.keys.minQty,
      maxQty: state.policies.maxKeysPerRequest,
      feePerKeyCents: state.policies.keyPriceCents,
    },
    spaces: state.spaces
      .filter((s) => s.buildingId === buildingId && s.active)
      .map((s) => {
        const p = currentPricing(state, s);
        return {
          id: s.id as PortalSpace["id"],
          category: s.category,
          name: s.name,
          hoursLabel: "",
          openHour: s.openHour,
          closeHour: s.closeHour,
          icon: "lounge" as const,
          ...(p
            ? {
                pricing: {
                  hourlyRateCents: p.hourlyRateCents,
                  minHours: p.minHours,
                  cleaningFeeCents: p.cleaningFeeCents,
                  maxGuests: p.maxGuests,
                  overtimeIncrementMinutes: p.overtimeMinutes,
                  overtimeIncrementCents: p.overtimeCents,
                  lateCancellationFeeCents: p.lateCancellationFeeCents,
                  freeCancellationDays: p.freeCancellationDays,
                  version: p.version,
                },
              }
            : {}),
        };
      }),
  };
}


export interface ExtraKeyPricingResult {
  keyType: PortalKeyType;
  quantity: number;
  unitAmountCents: number;
  totalCents: number;
  lineItems: PaymentLineItem[];
}

export function priceExtraKey(
  keyTypeId: string,
  qty: number,
  catalog: PricingCatalog
): ExtraKeyPricingResult {
  const keyType = catalog.keys.types.find((k) => k.id === keyTypeId);
  if (!keyType) {
    throw new Error(`Invalid key type: "${keyTypeId}".`);
  }

  const { minQty, maxQty, feePerKeyCents } = catalog.keys;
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
  catalog: PricingCatalog,
  options?: { dateIso?: string; startHour?: number }
): BookingPricingResult {
  const space = catalog.spaces.find((s) => s.id === spaceId);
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

export { refundForCancellation, type CancellationRefundResult } from "@/lib/payments/refund";
