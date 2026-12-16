// Resident portal navigation, UI wording and shared types.

export type PortalNavId =
  | "overview"
  | "payments"
  | "documents"
  | "guide"
  | "renewal"
  | "keys"
  | "spaces"
  | "feedback";

export interface PortalNavEntry {
  readonly id: PortalNavId;
  readonly label: string;
  readonly href: string;
  readonly icon:
    | "home"
    | "card"
    | "doc"
    | "book"
    | "renew"
    | "key"
    | "calendar"
    | "chat";
}

export interface PortalResidentMember {
  readonly id: string;
  readonly name: string;
  readonly initials: string;
  readonly email: string;
}

export interface PortalPaymentHistoryItem {
  readonly id: string;
  readonly dateIso: string;
  readonly description: string;
  readonly amountCents: number;
  readonly status: "Paid";
}

export interface PortalDocumentItem {
  readonly id: string;
  readonly group: "lease" | "bld";
  readonly title: string;
  readonly meta: string;
  readonly lead?: boolean;
  readonly flag?: string;
  readonly linkHref?: string;
  readonly linkLabel?: string;
  readonly isPrivate?: boolean;
}

export interface PortalKeyType {
  readonly unitPriceCents?: number;
  readonly id: "apartment" | "mailbox" | "fob";
  readonly label: string;
  readonly icon: "key" | "mail" | "fob";
}

export interface PortalSpacePricing {
  readonly hourlyRateCents: number;
  readonly minHours: number;
  readonly cleaningFeeCents: number;
  readonly maxGuests: number;
  readonly overtimeIncrementMinutes: number;
  readonly overtimeIncrementCents: number;
  readonly lateCancellationFeeCents: number;
  readonly freeCancellationDays: number;
  /** Price version in force (copied into the booking with the quote). */
  readonly version?: number;
}

export interface PortalSpace {
  readonly id:
    | "rooftop-terrace"
    | "resident-lounge"
    | "game-room"
    | "fitness-center"
    | "move-in-elevator"
    | "sauna"
    | "theater";
  readonly category: string;
  readonly name: string;
  readonly hoursLabel: string;
  readonly openHour: number;
  readonly closeHour: number;
  readonly icon: "roof" | "lounge" | "game" | "fitness" | "truck" | "sparkles" | "video";
  readonly guestFee?: { cents: number; included: number };
  readonly pricing?: PortalSpacePricing;
}

export interface LoungeFact {
  readonly icon:
    | "dollar"
    | "hourglass"
    | "sparkles"
    | "users"
    | "clock"
    | "calendar";
  readonly value: string;
  readonly label: string;
}

export interface LoungeRule {
  readonly icon:
    | "clipboard"
    | "clock"
    | "calendar"
    | "shield"
    | "wall"
    | "ban"
    | "wine"
    | "volume"
    | "lock";
  readonly title: string;
  readonly description: string;
}

export const GUIDE_PATH = "/resident-portal/dashboard/building-guide";
export const GUIDE_BUILDING = "the-fleet";

export const PORTAL_NAV_ITEMS: readonly PortalNavEntry[] = [
  {
    id: "overview",
    label: "Overview",
    href: "/resident-portal/dashboard",
    icon: "home",
  },
  {
    id: "payments",
    label: "Payments",
    href: "/resident-portal/dashboard/payments",
    icon: "card",
  },
  {
    id: "documents",
    label: "Documents",
    href: "/resident-portal/dashboard/documents",
    icon: "doc",
  },
  {
    id: "guide",
    label: "Building guide",
    href: GUIDE_PATH,
    icon: "book",
  },
  {
    id: "renewal",
    label: "Lease renewal",
    href: "/resident-portal/dashboard/renewal",
    icon: "renew",
  },
  {
    id: "keys",
    label: "Extra key",
    href: "/resident-portal/dashboard/extra-key",
    icon: "key",
  },
  {
    id: "spaces",
    label: "Book a space",
    href: "/resident-portal/dashboard/amenities",
    icon: "calendar",
  },
  {
    id: "feedback",
    label: "Feedback",
    href: "/resident-portal/dashboard/feedback",
    icon: "chat",
  },
];

/**
 * UI wording and option lists of the resident portal (not data: every resident, lease,
 * price, document and announcement comes from the database via src/lib/portal/data.ts).
 */
export const portalUiContent = {
  keys: {
    minQty: 1,
    types: [
      { id: "apartment", label: "Apartment key", icon: "key" },
      { id: "mailbox", label: "Mailbox key", icon: "mail" },
      { id: "fob", label: "Building fob", icon: "fob" },
    ] satisfies readonly PortalKeyType[],
  },
  spaces: {
    defaultDurationHours: 3,
    defaultStartHour: 18,
    defaultGuests: "1–10 guests",
    startHours: [9, 11, 13, 16, 18, 20] as const,
    durations: [3, 4, 5] as const,
    guestRanges: ["1–10 guests", "11–20 guests", "21–30 guests"] as const,
  },
  feedback: {
    ratingLabels: ["", "Poor", "Fair", "Okay", "Good", "Excellent"] as const,
    topics: [
      "Amenities",
      "Maintenance",
      "Building team",
      "Noise",
      "Packages and mail",
      "Other",
    ] as const,
    maxLength: 1000,
  },
} as const;
