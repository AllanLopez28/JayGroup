// DEMO DATA — valores de la referencia, reemplazar por datos reales.

import type {
  RenewalOffer,
  VisitWindowOption,
} from "@/lib/renewals/types";

export const RENEWAL_DEMO_CONSTANTS = {
  ref: "JG-REN-1042",
  leaseId: "lease-14c",
  unit: "Unit 14C",
  building: "The Fleet Brooklyn",
  photoUrl: "/images/portal/the-fleet-brooklyn.jpg",
  currentRentCents: 325000,
  currentEndIso: "2027-08-31",
  currentEndLabel: "Aug 31, 2027",
  respondByIso: "2027-06-15",
  signByIso: "2027-08-01",
  estOfferLabel: "early May 2027",
  esignExpectedIso: "2027-05-07",
  manager: {
    name: "Mimi",
    initials: "M",
    role: "Leasing Manager",
    phone: "(718) 963-0536",
    email: "info@jaygroupny.com",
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
  ],
  options: [
    {
      termMonths: 12 as const,
      monthlyRentCents: 329600,
      startIso: "2027-09-01",
      endIso: "2028-08-31",
      startLabel: "Sep 1, 2027",
      endLabel: "Aug 31, 2028",
      fixedUntilLabel: "Aug 2028",
    },
    {
      termMonths: 24 as const,
      monthlyRentCents: 336000,
      startIso: "2027-09-01",
      endIso: "2029-08-31",
      startLabel: "Sep 1, 2027",
      endLabel: "Aug 31, 2029",
      fixedUntilLabel: "Aug 2029",
    },
  ],
  visitWindows: [
    { start: "09:00", end: "11:00", label: "9–11 AM" },
    { start: "11:00", end: "13:00", label: "11 AM–1 PM" },
    { start: "14:00", end: "16:00", label: "2–4 PM" },
    { start: "16:00", end: "18:00", label: "4–6 PM" },
  ] satisfies readonly VisitWindowOption[],
  fullVisitSlots: {
    "2027-05-11": ["11:00"],
    "2027-05-13": ["09:00", "14:00"],
  } as Readonly<Record<string, readonly string[]>>,
  defaultVisitDateStartIso: "2027-05-10",
  declineReasons: [
    "Moving out of NYC",
    "Buying a home",
    "Need a different size",
    "Price",
    "Other",
  ] as const,
  askTopics: [
    "A different lease term",
    "The rent offer",
    "Something in my apartment",
    "Signing my lease",
    "Other",
  ] as const,
  defaultChangeReasons: [
    "Missing signature: Ana Reyes (page 6)",
    "Page 3 is hard to read",
  ] as const,
  defaultChangeComment:
    "Please upload all pages again with Ana's signature on page 6.",
} as const;

export function createInitialRenewalOffer(): RenewalOffer {
  return {
    id: "ren-1042",
    ref: RENEWAL_DEMO_CONSTANTS.ref,
    leaseId: RENEWAL_DEMO_CONSTANTS.leaseId,
    unit: RENEWAL_DEMO_CONSTANTS.unit,
    building: RENEWAL_DEMO_CONSTANTS.building,
    photoUrl: RENEWAL_DEMO_CONSTANTS.photoUrl,
    currentRentCents: RENEWAL_DEMO_CONSTANTS.currentRentCents,
    currentEndIso: RENEWAL_DEMO_CONSTANTS.currentEndIso,
    currentEndLabel: RENEWAL_DEMO_CONSTANTS.currentEndLabel,
    respondByIso: RENEWAL_DEMO_CONSTANTS.respondByIso,
    signByIso: RENEWAL_DEMO_CONSTANTS.signByIso,
    estOfferLabel: RENEWAL_DEMO_CONSTANTS.estOfferLabel,
    manager: { ...RENEWAL_DEMO_CONSTANTS.manager },
    residents: RENEWAL_DEMO_CONSTANTS.residents.map((r) => ({ ...r })),
    options: RENEWAL_DEMO_CONSTANTS.options.map((o) => ({ ...o })),
    stage: "offer",
    selectedTermMonths: null,
    acceptedTermMonths: null,
    acceptedRentCents: null,
    method: null,
    signing: {
      signers: RENEWAL_DEMO_CONSTANTS.residents.map((r) => ({
        residentId: r.id,
        name: r.name,
        initials: r.initials,
        email: r.email,
        signed: false,
        reminderSent: false,
      })),
      visit: null,
      uploads: [],
      changeReasons: [],
      changeComment: null,
    },
    declineReason: null,
    viewedAtIso: null,
    updatedAtIso: "2027-05-06T12:00:00Z",
  };
}
