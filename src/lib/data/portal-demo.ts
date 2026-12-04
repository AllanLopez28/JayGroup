// DEMO DATA — valores de la referencia, reemplazar por datos reales.

import { residentPortalConfig } from "@/lib/data/residents";
import { siteConfig } from "@/lib/data/site";

export type PortalNavId =
  | "overview"
  | "payments"
  | "documents"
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
}

export interface PortalSpace {
  readonly id:
    | "rooftop-terrace"
    | "resident-lounge"
    | "game-room"
    | "fitness-center";
  readonly category: string;
  readonly name: string;
  readonly hoursLabel: string;
  readonly openHour: number;
  readonly closeHour: number;
  readonly icon: "roof" | "lounge" | "game" | "fitness";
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

export const portalDemoData = {
  leaseId: "lease-14c",
  accountNumber: "JG-104827",
  building: {
    name: "The Fleet Brooklyn",
    unit: "Unit 14C",
    photoUrl: "/images/portal/the-fleet-brooklyn.jpg",
    photoAlt: "The Fleet Brooklyn",
  },
  primaryResident: {
    id: "dr",
    firstName: "Daniel",
    fullName: "Daniel Reyes",
    initials: "DR",
    email: "daniel.reyes@example.com",
  },
  residents: [
    {
      id: "dr",
      name: "Daniel Reyes",
      initials: "DR",
      email: "daniel.reyes@example.com",
    },
    {
      id: "ar",
      name: "Ana Reyes",
      initials: "AR",
      email: "ana.reyes@example.com",
    },
  ] satisfies readonly PortalResidentMember[],
  buildingTeam: {
    phone: siteConfig.contact.phone,
    phoneHref: siteConfig.contact.phoneHref,
    email: siteConfig.contact.email,
    emailHref: siteConfig.contact.emailHref,
    manageGoUrl: residentPortalConfig.portalUrl,
  },
  lease: {
    monthlyRentCents: 325000,
    currentEndIso: "2027-08-31",
    currentEndLabel: "Aug 31, 2027",
    nextDueIso: "2026-12-01",
    bankLabel: "checking ending in 4417",
    autopayEnabled: true,
  },
  paymentHistory: [
    {
      id: "2026-11",
      dateIso: "2026-11-01",
      description: "November rent",
      amountCents: 325000,
      status: "Paid",
    },
    {
      id: "2026-10",
      dateIso: "2026-10-01",
      description: "October rent",
      amountCents: 325000,
      status: "Paid",
    },
    {
      id: "2026-09",
      dateIso: "2026-09-01",
      description: "September rent",
      amountCents: 325000,
      status: "Paid",
    },
    {
      id: "2026-08",
      dateIso: "2026-08-01",
      description: "August rent",
      amountCents: 325000,
      status: "Paid",
    },
  ] satisfies readonly PortalPaymentHistoryItem[],
  documents: [
    {
      id: "lease-agreement",
      group: "lease",
      title: "Lease agreement",
      meta: "Unit 14C · Signed Sep 1, 2025",
      lead: true,
      isPrivate: true,
    },
    {
      id: "lease-renewal-form",
      group: "lease",
      title: "Lease renewal form",
      meta: "Fill out, sign and upload in Lease renewal",
      linkHref: "/resident-portal/dashboard/renewal",
      linkLabel: "Go to Lease renewal",
      isPrivate: true,
    },
    {
      id: "house-rules",
      group: "bld",
      title: "House rules & building policies",
      meta: "Apartment and common-area rules · Updated Jan 2026",
      isPrivate: true,
    },
    {
      id: "move-in-guide",
      group: "bld",
      title: "Move-in guide",
      meta: "Utilities, mail, packages and trash",
      isPrivate: true,
    },
    {
      id: "amenity-guidelines",
      group: "bld",
      title: "Amenity guidelines",
      meta: "Hours and booking rules for common spaces",
      isPrivate: true,
    },
    {
      id: "emergency-procedures",
      group: "bld",
      title: "Emergency procedures",
      meta: "Fire safety and building contacts",
      flag: "Keep handy",
      isPrivate: true,
    },
  ] satisfies readonly PortalDocumentItem[],
  keys: {
    feePerKeyCents: 2500,
    minQty: 1,
    maxQty: 4,
    pickupWindowLabel: "ready in 2 business days",
    types: [
      { id: "apartment", label: "Apartment key", icon: "key" },
      { id: "mailbox", label: "Mailbox key", icon: "mail" },
      { id: "fob", label: "Building fob", icon: "fob" },
    ] satisfies readonly PortalKeyType[],
  },
  spaces: {
    defaultSpaceId: "resident-lounge" as const,
    defaultDateIso: "2026-12-10",
    defaultDurationHours: 3,
    defaultStartHour: 18,
    defaultGuests: "1–10 guests",
    startHours: [9, 11, 13, 16, 18, 20] as const,
    durations: [3, 4, 5] as const,
    guestRanges: ["1–10 guests", "11–20 guests", "21–30 guests"] as const,
    items: [
      {
        id: "rooftop-terrace",
        category: "Outdoor",
        name: "Rooftop terrace",
        hoursLabel: "8 AM – 10 PM",
        openHour: 8,
        closeHour: 22,
        icon: "roof",
      },
      {
        id: "resident-lounge",
        category: "Private events",
        name: "Resident lounge",
        hoursLabel: "Until 11 PM",
        openHour: 9,
        closeHour: 23,
        icon: "lounge",
        pricing: {
          hourlyRateCents: 25000,
          minHours: 3,
          cleaningFeeCents: 15000,
          maxGuests: 30,
          overtimeIncrementMinutes: 15,
          overtimeIncrementCents: 6250,
          lateCancellationFeeCents: 20000,
          freeCancellationDays: 10,
        },
      },
      {
        id: "game-room",
        category: "Indoor",
        name: "Game room",
        hoursLabel: "9 AM – 10 PM",
        openHour: 9,
        closeHour: 22,
        icon: "game",
      },
      {
        id: "fitness-center",
        category: "Wellness",
        name: "Fitness center",
        hoursLabel: "Open 24 hours",
        openHour: 0,
        closeHour: 24,
        icon: "fitness",
      },
    ] satisfies readonly PortalSpace[],
    loungeFacts: [
      { icon: "dollar", value: "$250", label: "Per hour" },
      { icon: "hourglass", value: "3 hours", label: "Minimum · $750" },
      { icon: "sparkles", value: "$150", label: "Cleaning fee" },
      { icon: "users", value: "30", label: "Maximum guests" },
      { icon: "clock", value: "11:00 PM", label: "Firm closing time" },
      { icon: "calendar", value: "10 days", label: "Notice to cancel free" },
    ] satisfies readonly LoungeFact[],
    loungeRules: [
      {
        icon: "clipboard",
        title: "Guest list 48 hours ahead",
        description:
          "Guests check in with building staff and may be asked for ID.",
      },
      {
        icon: "clock",
        title: "Overtime is billed",
        description:
          "$62.50 per 15 minutes. It never extends the 11:00 PM close.",
      },
      {
        icon: "calendar",
        title: "Late cancellation: $200",
        description:
          "Cancel in writing 10+ days before the event to pay nothing.",
      },
      {
        icon: "shield",
        title: "You host, you stay",
        description:
          "Be present throughout. You're responsible for guests and any damage.",
      },
      {
        icon: "wall",
        title: "Nothing on the walls",
        description: "No tape, nails or hooks. Return furniture to its place.",
      },
      {
        icon: "ban",
        title: "No pets, smoking or vaping",
        description:
          "Service animals and legally required accommodations excepted.",
      },
      {
        icon: "wine",
        title: "Alcohol for 21+ only",
        description:
          "No sale of alcohol without the required legal authorizations.",
      },
      {
        icon: "volume",
        title: "Music at a reasonable volume",
        description: "DJs allowed. Lower it right away if staff ask.",
      },
      {
        icon: "lock",
        title: "Lounge access only",
        description: "No rooftop, other amenities or residential floors.",
      },
    ] satisfies readonly LoungeRule[],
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
  announcements: {
    featured: {
      badge: "Important · Rent policy",
      amount: "$50",
      amountNoteLine1: "Late fee after",
      amountNoteLine2: "the 5th day",
      title: "Rent is due on the 1st of every month",
      description:
        "Rent not received within 5 days of the due date is charged a $50 late fee on your next statement.",
      nextDueLabel: "Jan 1, 2027",
      autopayNote: "Autopay on",
    },
    items: [
      {
        id: "water-shutoff",
        icon: "droplet" as const,
        category: "Maintenance",
        title: "Water shut-off · Tue, Dec 9, 10 AM – 2 PM",
        description:
          "Floors 10–16 for a scheduled riser repair. Please store water ahead of time.",
        dateLabel: "Dec 3",
        unread: true,
      },
      {
        id: "office-hours",
        icon: "calendar" as const,
        category: "Office hours",
        title: "Management office closed Dec 25 and Jan 1",
        description:
          "Rent payments and portal requests still work as usual on holidays.",
        dateLabel: "Dec 2",
        unread: true,
      },
      {
        id: "heat-season",
        icon: "thermometer" as const,
        category: "Heat season",
        title: "Heat is on through May 31",
        description:
          "No heat or hot water? Call the building team at (718) 963-0536.",
        dateLabel: "Oct 1",
        unread: false,
      },
    ],
  },
} as const;
