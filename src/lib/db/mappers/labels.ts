// Small value mappings between database enums and the domain/admin types.

import type { AdminKeyRequest, RentMethod } from "@/lib/admin/types";

export const KEY_TYPE_LABEL = {
  apartment: "Apartment key",
  mailbox: "Mailbox key",
  fob: "Building fob",
} as const satisfies Record<string, AdminKeyRequest["keyType"]>;

export type KeyTypeId = keyof typeof KEY_TYPE_LABEL;

export function keyTypeFromLabel(label: AdminKeyRequest["keyType"]): KeyTypeId {
  const found = (Object.keys(KEY_TYPE_LABEL) as KeyTypeId[]).find((k) => KEY_TYPE_LABEL[k] === label);
  if (!found) throw new Error(`Unknown key type: ${label}`);
  return found;
}

export const RENT_METHOD_LABEL = {
  autopay_ach: "Autopay ACH",
  manual: "Manual",
  other: "Other",
} as const satisfies Record<string, RentMethod>;

export type RentMethodId = keyof typeof RENT_METHOD_LABEL;

export function rentMethodFromLabel(label: RentMethod): RentMethodId {
  const found = (Object.keys(RENT_METHOD_LABEL) as RentMethodId[]).find((k) => RENT_METHOD_LABEL[k] === label);
  return found ?? "other";
}

const BRAND_LABEL: Record<string, string> = {
  visa: "Visa",
  mastercard: "Mastercard",
  amex: "Amex",
  discover: "Discover",
};

export function cardLabel(brand: string | null, last4: string | null): string | null {
  if (!last4) return null;
  const b = brand ? (BRAND_LABEL[brand.toLowerCase()] ?? brand[0].toUpperCase() + brand.slice(1)) : "Card";
  return `${b} •••• ${last4}`;
}

export function parseCardLabel(label: string | null): { brand: string | null; last4: string | null } {
  if (!label) return { brand: null, last4: null };
  const m = /^(.+?)\s+•+\s+(\d{4})$/.exec(label.trim());
  if (!m) return { brand: null, last4: null };
  return { brand: m[1].toLowerCase(), last4: m[2] };
}

export function initialsOf(name: string): string {
  return name
    .split(" ")
    .map((x) => x[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
}
