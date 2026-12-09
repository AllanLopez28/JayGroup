// DEMO DATA — values from the admin-panel HTML reference, adapted so the fixtures are
// coherent with the demo clock (2026-12-04). Replace with real data later.
// No real residents, payments or e-mails. Money in integer cents.
//
// Coherence changes vs. the reference (documented in docs/admin-panel.md):
// - Bookings belong to residents of the space's building (all spaces are at The Fleet).
// - No late fee is charged inside December's 5-day grace period: the overdue balances
//   come from unpaid November rent.
// - Building names, neighborhoods, addresses and photos come from src/lib/data/buildings.ts
//   (Sunrose Tower is Hamilton Heights). Unit counts here are a reduced SAMPLE inventory.

import { buildings as portfolio, nextProjectSkyline } from "@/lib/data/buildings";
import { siteConfig } from "@/lib/data/site";
import { buildRenewalOffer } from "@/lib/admin/adapters";
import { DEMO_PROFILES } from "@/lib/admin/demo-profiles";
import { addMonths, DEMO_START_DATE, periodOf } from "@/lib/admin/time";
import type {
  AdminAnnouncement,
  AdminAuditEntry,
  AdminBooking,
  AdminBuilding,
  AdminDocument,
  AdminFeedback,
  AdminKeyRequest,
  AdminLease,
  AdminMessage,
  AdminPayment,
  AdminPaymentEvent,
  AdminRenewal,
  AdminResident,
  AdminSpace,
  AdminState,
  AdminUnit,
  EmailTemplate,
  Policies,
  RentCharge,
  RentMethod,
  StaffUser,
} from "@/lib/admin/types";
import { ADMIN_STATE_VERSION } from "@/lib/admin/types";
import type { RenewalManager, RenewalStage, SigningMethod, VisitTrack } from "@/lib/renewals/types";
import type { PaymentStatus } from "@/lib/payments/types";

const $ = (dollars: number) => Math.round(dollars * 100);

export const FLEET_PHOTO = "/images/portal/the-fleet-brooklyn.jpg";
export const LOUNGE_AGREEMENT_PDF = "/documents/the-fleet-resident-lounge-agreement.pdf";

/* ---------------- buildings ---------------- */

interface BuildingSeed {
  id: string;
  sampleUnits: number;
  manager: string;
}

// TODO(client): confirm which buildings join the portal and who manages each one.
const BUILDING_SEEDS: BuildingSeed[] = [
  { id: "99-fleet", sampleUnits: 12, manager: "Mimi" },
  { id: "the-fleet", sampleUnits: 16, manager: "Mimi" },
  { id: "inwood", sampleUnits: 8, manager: "Unassigned" },
  { id: "dome", sampleUnits: 8, manager: "Unassigned" },
  { id: "sunrose", sampleUnits: 10, manager: "Unassigned" },
  { id: "1889-atlantic", sampleUnits: 6, manager: "Unassigned" },
  { id: "greenpoint-waterfront", sampleUnits: 0, manager: "Unassigned" },
];

function seedBuildings(): AdminBuilding[] {
  return BUILDING_SEEDS.map((s) => {
    const team = { teamPhone: siteConfig.contact.phone, teamEmail: siteConfig.contact.email };
    if (s.id === "greenpoint-waterfront") {
      return {
        id: s.id,
        name: nextProjectSkyline.name,
        hood: `${nextProjectSkyline.hood} · in development`,
        address: "—",
        photo: null,
        inDevelopment: true,
        sampleUnits: 0,
        managerName: s.manager,
        ...team,
      };
    }
    const b = portfolio.find((x) => x.id === s.id);
    if (!b) {
      throw new Error(`Building ${s.id} missing from src/lib/data/buildings.ts`);
    }
    return {
      id: b.id,
      name: b.name,
      hood: b.boro === "Manhattan" ? `${b.hood}, Manhattan` : b.hood,
      address: b.address,
      photo: b.id === "the-fleet" ? FLEET_PHOTO : (b.image ?? null),
      inDevelopment: false,
      sampleUnits: s.sampleUnits,
      managerName: s.manager,
      ...team,
    };
  });
}

/* ---------------- households ---------------- */

interface HouseholdSeed {
  id: string;
  name: string;
  co?: { id: string; name: string; email?: string };
  b: string;
  unit: string;
  status: AdminLease["status"];
  portal: AdminResident["portal"];
  rent: number;
  autopay: boolean;
  start: string;
  end: string;
  last: string | null;
  email: string;
  phone?: string;
  acct: string;
  bank?: string;
}

const HOUSEHOLDS: HouseholdSeed[] = [
  { id: "dr", name: "Daniel Reyes", co: { id: "ar", name: "Ana Reyes", email: "ana.reyes@example.com" }, b: "the-fleet", unit: "14C", status: "active", portal: "active", rent: 3250, autopay: true, start: "2025-09-01", end: "2027-08-31", last: "2026-12-03", email: "daniel.reyes@example.com", phone: "(347) 555-0142", acct: "JG-104827", bank: "Checking ending in 4417" },
  { id: "mk", name: "Maya Klein", b: "the-fleet", unit: "9A", status: "active", portal: "active", rent: 2950, autopay: false, start: "2025-03-01", end: "2027-02-28", last: "2026-11-28", email: "maya.klein@example.com", acct: "JG-104611" },
  { id: "jt", name: "Jordan Taylor", co: { id: "st", name: "Sam Taylor" }, b: "the-fleet", unit: "11B", status: "active", portal: "active", rent: 3400, autopay: true, start: "2025-02-01", end: "2027-01-31", last: "2026-12-02", email: "jordan.taylor@example.com", acct: "JG-104590", bank: "Checking ending in 0912" },
  { id: "sp", name: "Sofia Park", b: "the-fleet", unit: "6D", status: "active", portal: "active", rent: 2875, autopay: true, start: "2025-04-01", end: "2027-03-31", last: "2026-12-01", email: "sofia.park@example.com", phone: "(347) 555-0188", acct: "JG-104702", bank: "Checking ending in 1881" },
  { id: "lw", name: "Liam Walsh", b: "99-fleet", unit: "12F", status: "active", portal: "active", rent: 3600, autopay: true, start: "2024-03-01", end: "2027-02-28", last: "2026-11-30", email: "liam.walsh@example.com", acct: "JG-103318", bank: "Checking ending in 9032" },
  { id: "ng", name: "Nora Grant", b: "99-fleet", unit: "7C", status: "active", portal: "active", rent: 3150, autopay: false, start: "2025-11-01", end: "2027-10-31", last: "2026-11-21", email: "nora.grant@example.com", acct: "JG-104955" },
  { id: "ah", name: "Aiden Hughes", co: { id: "ph", name: "Priya Hughes" }, b: "inwood", unit: "4B", status: "active", portal: "active", rent: 2400, autopay: true, start: "2025-04-01", end: "2027-03-31", last: "2026-11-29", email: "aiden.hughes@example.com", acct: "JG-205114", bank: "Checking ending in 5520" },
  { id: "ec", name: "Elena Cruz", b: "inwood", unit: "2A", status: "active", portal: "active", rent: 2250, autopay: false, start: "2025-07-01", end: "2027-06-30", last: "2026-11-10", email: "elena.cruz@example.com", acct: "JG-205203" },
  // Renewed (JG-REN-1028 completed): the lease already runs through Dec 31, 2027.
  { id: "bo", name: "Ben Okafor", b: "dome", unit: "5C", status: "active", portal: "active", rent: 3050, autopay: true, start: "2024-01-01", end: "2027-12-31", last: "2026-11-27", email: "ben.okafor@example.com", acct: "JG-306021", bank: "Checking ending in 2207" },
  { id: "rl", name: "Rachel Lin", b: "dome", unit: "3B", status: "notice", portal: "active", rent: 2900, autopay: true, start: "2025-01-16", end: "2027-01-15", last: "2026-11-18", email: "rachel.lin@example.com", acct: "JG-306140", bank: "Checking ending in 6140" },
  { id: "tm", name: "Tom Murphy", b: "sunrose", unit: "15A", status: "active", portal: "active", rent: 3700, autopay: true, start: "2025-10-01", end: "2027-09-30", last: "2026-12-02", email: "tom.murphy@example.com", acct: "JG-407301", bank: "Checking ending in 7301" },
  { id: "ip", name: "Isabel Price", b: "sunrose", unit: "8C", status: "active", portal: "active", rent: 3350, autopay: false, start: "2026-03-01", end: "2027-02-28", last: "2026-11-25", email: "isabel.price@example.com", acct: "JG-407415" },
  { id: "ck", name: "Chris Kim", b: "1889-atlantic", unit: "2R", status: "active", portal: "invited", rent: 2600, autopay: true, start: "2026-08-01", end: "2027-07-31", last: null, email: "chris.kim@example.com", acct: "JG-508012", bank: "Checking ending in 8012" },
  { id: "hs", name: "Hannah Scott", b: "1889-atlantic", unit: "3F", status: "former", portal: "disabled", rent: 2500, autopay: false, start: "2025-11-01", end: "2026-10-31", last: "2026-10-30", email: "hannah.scott@example.com", acct: "JG-508033" },
];

/** Daniel Reyes keeps the lease id used by the existing resident portal demo. */
export function leaseIdFor(residentId: string): string {
  return residentId === "dr" ? "lease-14c" : `lease-${residentId}`;
}

function unitId(buildingId: string, label: string): string {
  return `${buildingId}:${label}`;
}

function seedHouseholds(): { leases: AdminLease[]; residents: AdminResident[] } {
  const leases: AdminLease[] = [];
  const residents: AdminResident[] = [];
  for (const h of HOUSEHOLDS) {
    const leaseId = leaseIdFor(h.id);
    leases.push({
      id: leaseId,
      buildingId: h.b,
      unitId: unitId(h.b, h.unit),
      accountNumber: h.acct,
      startIso: h.start,
      endIso: h.end,
      rentCents: $(h.rent),
      depositCents: $(h.rent),
      autopay: h.autopay,
      bankLabel: h.autopay ? (h.bank ?? "Bank on file") : null,
      status: h.status,
    });
    residents.push({
      id: h.id,
      leaseId,
      isPrimary: true,
      fullName: h.name,
      email: h.email,
      phone: h.phone ?? null,
      portal: h.portal,
      lastVisitIso: h.last,
    });
    if (h.co) {
      residents.push({
        id: h.co.id,
        leaseId,
        isPrimary: false,
        fullName: h.co.name,
        email: h.co.email ?? null,
        phone: null,
        portal: h.co.email ? "active" : "invited",
        lastVisitIso: null,
      });
    }
  }
  return { leases, residents };
}

/** Named households plus generated sample units (occupied / vacant) up to the sample size. */
function seedUnits(buildings: AdminBuilding[], leases: AdminLease[]): AdminUnit[] {
  const units: AdminUnit[] = [];
  for (const b of buildings) {
    const list: AdminUnit[] = leases
      .filter((l) => l.buildingId === b.id && l.status !== "former")
      .map((l) => {
        const label = l.unitId.split(":")[1];
        return {
          id: l.unitId,
          buildingId: b.id,
          label,
          floor: parseInt(label, 10),
          status: l.status === "notice" ? "notice" : "occupied",
          leaseId: l.id,
        };
      });
    let i = 0;
    while (list.length < b.sampleUnits) {
      const label = `${2 + Math.floor(i / 4)}${"ABCD"[i % 4]}`;
      i += 1;
      if (list.some((x) => x.label === label)) continue;
      list.push({
        id: unitId(b.id, label),
        buildingId: b.id,
        label,
        floor: parseInt(label, 10),
        status: i % 4 === 0 ? "vacant" : "occupied",
        leaseId: null,
      });
    }
    // Former households free their unit: keep it in the inventory as vacant.
    for (const l of leases.filter((x) => x.buildingId === b.id && x.status === "former")) {
      const label = l.unitId.split(":")[1];
      if (!list.some((x) => x.label === label)) {
        list.push({ id: l.unitId, buildingId: b.id, label, floor: parseInt(label, 10), status: "vacant", leaseId: null });
      }
    }
    list.sort((a, c) => a.floor - c.floor || a.label.localeCompare(c.label));
    units.push(...list);
  }
  return units;
}

/* ---------------- rent ledger ---------------- */

const LEDGER_FIRST_PERIOD = "2026-07";

function seedRent(leases: AdminLease[]): RentCharge[] {
  const charges: RentCharge[] = [];
  const current = periodOf(DEMO_START_DATE);
  let n = 0;
  for (let p = LEDGER_FIRST_PERIOD; p <= current; p = addMonths(p, 1)) {
    for (const l of leases) {
      if (periodOf(l.startIso) > p || periodOf(l.endIso) < p) continue;
      const resId = l.id === "lease-14c" ? "dr" : l.id.replace("lease-", "");
      const method: RentMethod = l.autopay ? "Autopay ACH" : "Manual";
      const charge: RentCharge = { id: `RC-${p}-${resId}`, leaseId: l.id, period: p, rentCents: l.rentCents, lateFeeCents: 0, waivedReason: null, payments: [] };
      const pay = (amount: number, day: string, m: RentMethod = method) =>
        charge.payments.push({ id: `RP-${++n}`, amountCents: amount, dateIso: `${p}-${day}`, method: m });

      const unpaidNovember = p === "2026-11" && (resId === "mk" || resId === "ec");
      if (unpaidNovember) {
        charge.lateFeeCents = $(50);
      } else if (p === current) {
        if (l.autopay) pay(l.rentCents, "01");
        else if (resId === "ng") pay($(1575), "02");
        // mk, ec and ip have not paid December yet (still inside the grace period).
      } else if (p === "2026-10" && resId === "ec") {
        charge.lateFeeCents = $(50);
        pay(l.rentCents + $(50), "09");
      } else {
        pay(l.rentCents, l.autopay ? "01" : "03");
      }
      charges.push(charge);
    }
  }
  return charges;
}

/* ---------------- spaces ---------------- */

function seedSpaces(): AdminSpace[] {
  const free = { pricing: [], agreements: [], blocked: [] };
  return [
    { id: "rooftop-terrace", buildingId: "the-fleet", category: "Outdoor", name: "Rooftop terrace", openHour: 8, closeHour: 22, active: true, ...free },
    {
      id: "resident-lounge",
      buildingId: "the-fleet",
      category: "Private events",
      name: "Resident lounge",
      openHour: 9,
      closeHour: 23,
      active: true,
      pricing: [
        { version: 1, effectiveIso: "2026-01-01", hourlyRateCents: $(250), minHours: 3, cleaningFeeCents: $(150), maxGuests: 30, overtimeMinutes: 15, overtimeCents: $(62.5), lateCancellationFeeCents: $(200), freeCancellationDays: 10 },
      ],
      agreements: [{ version: "v1", status: "published", createdIso: "2026-11-27", fileName: "the-fleet-resident-lounge-agreement.pdf" }],
      blocked: [],
    },
    { id: "game-room", buildingId: "the-fleet", category: "Indoor", name: "Game room", openHour: 9, closeHour: 22, active: true, ...free },
    { id: "fitness-center", buildingId: "the-fleet", category: "Wellness", name: "Fitness center", openHour: 0, closeHour: 24, active: true, ...free },
  ];
}

function loungeQuote(hours: number): AdminBooking["quote"] {
  const rental = $(250) * hours;
  return { pricingVersion: 1, hourlyRateCents: $(250), hours, rentalCents: rental, cleaningCents: $(150), totalCents: rental + $(150), lateCancellationFeeCents: $(200), freeCancellationDays: 10 };
}

/* ---------------- bookings, keys, payments ---------------- */

interface BookingSeed {
  id: string;
  res: string;
  space: string;
  date: string;
  start: number;
  dur: number;
  guests: string;
  status: AdminBooking["status"];
  deadline?: string;
  agree?: string;
  pay?: string;
  reason?: string;
  created: string;
}

const BOOKINGS: BookingSeed[] = [
  { id: "BK-2041", res: "mk", space: "resident-lounge", date: "2026-12-12", start: 18, dur: 3, guests: "21–30 guests", status: "pending_approval", deadline: "2026-12-06T08:00", agree: "2026-12-01", pay: "PAY-7781", created: "2026-12-01T08:00" },
  { id: "BK-2040", res: "dr", space: "rooftop-terrace", date: "2026-12-07", start: 16, dur: 2, guests: "1–10 guests", status: "requested", created: "2026-12-03T19:10" },
  { id: "BK-2038", res: "jt", space: "resident-lounge", date: "2026-12-19", start: 19, dur: 4, guests: "11–20 guests", status: "pending_approval", deadline: "2026-12-09T08:41", agree: "2026-12-04", pay: "PAY-7790", created: "2026-12-04T08:41" },
  { id: "BK-2036", res: "sp", space: "game-room", date: "2026-12-05", start: 13, dur: 2, guests: "1–10 guests", status: "approved", created: "2026-12-01T12:30" },
  { id: "BK-2033", res: "sp", space: "resident-lounge", date: "2026-12-10", start: 18, dur: 3, guests: "11–20 guests", status: "approved", agree: "2026-11-24", pay: "PAY-7702", created: "2026-11-24T17:05" },
  { id: "BK-2030", res: "mk", space: "rooftop-terrace", date: "2026-12-08", start: 11, dur: 2, guests: "1–10 guests", status: "requested", created: "2026-12-02T09:45" },
  { id: "BK-2029", res: "jt", space: "resident-lounge", date: "2026-12-11", start: 20, dur: 3, guests: "21–30 guests", status: "declined", reason: "Overlaps with a building event", agree: "2026-11-20", pay: "PAY-7650", created: "2026-11-20T10:00" },
  { id: "BK-2026", res: "dr", space: "fitness-center", date: "2026-12-09", start: 9, dur: 1, guests: "Just me", status: "cancelled", created: "2026-11-30T07:00" },
];

function seedBookings(): AdminBooking[] {
  return BOOKINGS.map((b) => {
    const paid = b.space === "resident-lounge";
    return {
      id: b.id,
      residentId: b.res,
      buildingId: "the-fleet",
      spaceId: b.space,
      dateIso: b.date,
      startHour: b.start,
      durationHours: b.dur,
      guests: b.guests,
      status: b.status,
      quote: paid ? loungeQuote(b.dur) : null,
      agreement: b.agree ? { version: "v1", acceptedIso: b.agree } : null,
      paymentId: b.pay ?? null,
      approvalDeadline: b.deadline ?? null,
      declineReason: b.reason ?? null,
      createdIso: b.created,
      checklist: (b.status === "approved" && paid ? { guests: true } : {}) as Record<string, boolean>,
      notes: [],
    };
  });
}

interface KeySeed {
  id: string;
  res: string;
  type: AdminKeyRequest["keyType"];
  qty: number;
  status: AdminKeyRequest["status"];
  date: string;
  pay: string;
  by?: string;
}

const KEYS: KeySeed[] = [
  { id: "KR-311", res: "dr", type: "Apartment key", qty: 2, status: "paid_pending_pickup", date: "2026-12-02", pay: "PAY-7795" },
  { id: "KR-310", res: "sp", type: "Building fob", qty: 1, status: "paid_pending_pickup", date: "2026-12-03", pay: "PAY-7799" },
  { id: "KR-309", res: "lw", type: "Mailbox key", qty: 1, status: "ready_for_pickup", date: "2026-11-30", pay: "PAY-7760" },
  { id: "KR-306", res: "ah", type: "Apartment key", qty: 1, status: "picked_up", date: "2026-11-24", pay: "PAY-7711", by: "Priya Hughes" },
  { id: "KR-305", res: "tm", type: "Building fob", qty: 2, status: "pending_payment", date: "2026-12-04", pay: "PAY-7803" },
  { id: "KR-301", res: "ec", type: "Mailbox key", qty: 1, status: "refunded", date: "2026-11-15", pay: "PAY-7620" },
];

function seedKeys(buildingOf: (res: string) => string): AdminKeyRequest[] {
  return KEYS.map((k) => ({
    id: k.id,
    residentId: k.res,
    buildingId: buildingOf(k.res),
    keyType: k.type,
    quantity: k.qty,
    unitPriceCents: $(25),
    totalCents: $(25) * k.qty,
    status: k.status,
    requestedIso: k.date,
    paidIso: k.status === "pending_payment" ? null : k.date,
    paymentId: k.pay,
    pickedUpBy: k.by ?? null,
    notes: [],
  }));
}

interface PaymentSeed {
  id: string;
  res: string;
  purpose: AdminPayment["purpose"];
  req: string;
  amount: number;
  refunded: number;
  status: PaymentStatus;
  card: string | null;
  date: string;
  deadline?: string;
  review?: boolean;
}

const PAYMENTS: PaymentSeed[] = [
  { id: "PAY-7803", res: "tm", purpose: "extra_key", req: "KR-305", amount: 50, refunded: 0, status: "pending_payment", card: null, date: "2026-12-04" },
  { id: "PAY-7799", res: "sp", purpose: "extra_key", req: "KR-310", amount: 25, refunded: 0, status: "paid", card: "Visa •••• 1881", date: "2026-12-03" },
  { id: "PAY-7795", res: "dr", purpose: "extra_key", req: "KR-311", amount: 50, refunded: 0, status: "paid", card: "Visa •••• 4417", date: "2026-12-02" },
  { id: "PAY-7790", res: "jt", purpose: "space_booking", req: "BK-2038", amount: 1150, refunded: 0, status: "authorized", card: "Amex •••• 3005", date: "2026-12-04", deadline: "2026-12-09T08:41" },
  { id: "PAY-7781", res: "mk", purpose: "space_booking", req: "BK-2041", amount: 900, refunded: 0, status: "authorized", card: "Mastercard •••• 2210", date: "2026-12-01", deadline: "2026-12-06T08:00" },
  { id: "PAY-7760", res: "lw", purpose: "extra_key", req: "KR-309", amount: 25, refunded: 0, status: "paid", card: "Visa •••• 9032", date: "2026-11-30" },
  { id: "PAY-7711", res: "ah", purpose: "extra_key", req: "KR-306", amount: 25, refunded: 0, status: "paid", card: "Visa •••• 5520", date: "2026-11-24" },
  { id: "PAY-7702", res: "sp", purpose: "space_booking", req: "BK-2033", amount: 900, refunded: 0, status: "captured", card: "Visa •••• 7741", date: "2026-11-24", review: true },
  { id: "PAY-7650", res: "jt", purpose: "space_booking", req: "BK-2029", amount: 900, refunded: 0, status: "released", card: "Amex •••• 3005", date: "2026-11-20" },
  { id: "PAY-7620", res: "ec", purpose: "extra_key", req: "KR-301", amount: 25, refunded: 25, status: "refunded", card: "Mastercard •••• 6618", date: "2026-11-15" },
];

const EVENT_STEPS: Partial<Record<PaymentStatus, string[]>> = {
  pending_payment: ["Checkout created (simulated)"],
  paid: ["Checkout created (simulated)", "checkout.session.completed (simulated)", "Paid"],
  authorized: ["Checkout created (simulated)", "checkout.session.completed (simulated)", "Authorized · hold placed"],
  captured: ["Checkout created (simulated)", "Authorized · hold placed", "Approved by staff", "Captured", "charge.dispute.created (simulated)"],
  released: ["Checkout created (simulated)", "Authorized · hold placed", "Declined by staff", "Released"],
  refunded: ["Checkout created (simulated)", "Paid", "Refund issued"],
};

function seedPayments(buildingOf: (res: string) => string, bookings: AdminBooking[], keys: AdminKeyRequest[]): AdminPayment[] {
  return PAYMENTS.map((p) => {
    const steps = (EVENT_STEPS[p.status] ?? []).filter((s) => p.review || !s.startsWith("charge.dispute"));
    const events: AdminPaymentEvent[] = steps.map((label, i) => ({
      atIso: `${p.date}T${String(10 + i).padStart(2, "0")}:00`,
      label,
      ref: `evt_demo_${p.id.slice(4)}_${i + 1}`,
    }));
    const booking = bookings.find((b) => b.id === p.req);
    const key = keys.find((k) => k.id === p.req);
    const lineItems = booking?.quote
      ? [
          { label: `Resident lounge (${booking.quote.hours} hr)`, amountCents: booking.quote.rentalCents },
          { label: "Cleaning fee", amountCents: booking.quote.cleaningCents },
        ]
      : key
        ? [{ label: `Extra key — ${key.keyType} × ${key.quantity}`, amountCents: key.totalCents }]
        : [];
    return {
      id: p.id,
      purpose: p.purpose,
      requestId: p.req,
      residentId: p.res,
      buildingId: buildingOf(p.res),
      amountCents: $(p.amount),
      refundedCents: $(p.refunded),
      status: p.status,
      cardLabel: p.card,
      createdIso: p.date,
      approvalDeadline: p.deadline ?? null,
      needsReview: !!p.review,
      lineItems,
      events,
    };
  });
}

/* ---------------- renewals ---------------- */

interface RenewalSeed {
  ref: string | null;
  res: string;
  stage: RenewalStage;
  opts: [12 | 24, number][];
  accepted: 12 | 24 | null;
  method: SigningMethod | null;
  respondBy: string;
  signBy: string;
  viewed: string | null;
  signed: string[];
  visit?: VisitTrack;
  upload?: { name: string; at: string };
  declineReason?: string;
  est?: string;
  created?: string;
}

const RENEWALS: RenewalSeed[] = [
  { ref: "JG-REN-1042", res: "dr", stage: "offer", opts: [[12, 3296], [24, 3360]], accepted: null, method: null, respondBy: "2027-06-15", signBy: "2027-08-01", viewed: "2026-12-03", signed: [], created: "2026-11-30T10:00" },
  { ref: "JG-REN-1039", res: "mk", stage: "esign_requested", opts: [[12, 3010]], accepted: 12, method: "esign", respondBy: "2026-12-20", signBy: "2027-01-31", viewed: "2026-11-20", signed: [], created: "2026-11-10T10:00" },
  { ref: "JG-REN-1037", res: "sp", stage: "visit_requested", opts: [[12, 2935]], accepted: 12, method: "visit", respondBy: "2027-01-15", signBy: "2027-02-28", viewed: "2026-11-30", signed: [], created: "2026-11-10T10:00",
    visit: { dateIso: "2026-12-08", windowStart: "16:00", windowLabel: "4–6 PM", phone: "(347) 555-0188", language: "English", attendeeIds: ["sp"], notes: "Prefers late afternoon" } },
  { ref: "JG-REN-1035", res: "lw", stage: "upload_review", opts: [[12, 3670]], accepted: 12, method: "upload", respondBy: "2026-12-31", signBy: "2027-01-31", viewed: "2026-11-15", signed: [], created: "2026-11-02T10:00",
    upload: { name: "renewal-lease-12F-signed.pdf", at: "2026-12-02T15:20" } },
  { ref: "JG-REN-1033", res: "jt", stage: "countersign", opts: [[24, 3540]], accepted: 24, method: "esign", respondBy: "2026-11-30", signBy: "2027-01-10", viewed: "2026-11-02", signed: ["jt", "st"], created: "2026-10-20T10:00" },
  { ref: "JG-REN-1031", res: "ah", stage: "esign_sent", opts: [[12, 2450]], accepted: 12, method: "esign", respondBy: "2027-01-15", signBy: "2027-02-28", viewed: "2026-11-24", signed: ["ah"], created: "2026-11-10T10:00" },
  { ref: "JG-REN-1028", res: "bo", stage: "completed", opts: [[12, 3110]], accepted: 12, method: "visit", respondBy: "2026-10-15", signBy: "2026-11-30", viewed: "2026-09-20", signed: ["bo"], created: "2026-09-01T10:00" },
  { ref: "JG-REN-1026", res: "rl", stage: "declined", opts: [[12, 2960]], accepted: null, method: null, respondBy: "2026-11-15", signBy: "2026-12-15", viewed: "2026-10-25", signed: [], declineReason: "Relocating for work", created: "2026-09-15T10:00" },
  { ref: null, res: "ip", stage: "not_due", opts: [], accepted: null, method: null, respondBy: "", signBy: "", viewed: null, signed: [], est: "now (lease ends in 86 days)" },
];

/** Current lease end before the renewal (bo's lease was already extended). */
const PRE_RENEWAL_END: Record<string, string> = { bo: "2026-12-31" };

function managerFor(b: AdminBuilding): RenewalManager {
  return {
    name: b.managerName === "Unassigned" ? "Leasing team" : b.managerName,
    initials: b.managerName === "Unassigned" ? "LT" : b.managerName.slice(0, 1),
    role: "Leasing Manager",
    phone: b.teamPhone,
    email: b.teamEmail,
  };
}

function seedRenewals(buildings: AdminBuilding[], leases: AdminLease[], residents: AdminResident[]): AdminRenewal[] {
  return RENEWALS.map((r) => {
    const leaseId = leaseIdFor(r.res);
    const lease = leases.find((l) => l.id === leaseId)!;
    const building = buildings.find((b) => b.id === lease.buildingId)!;
    const household = residents.filter((x) => x.leaseId === leaseId);
    const unitLabel = lease.unitId.split(":")[1];
    const id = r.ref ?? `pending-${leaseId}`;
    const offer = buildRenewalOffer({
      ref: id,
      leaseId,
      unitLabel,
      buildingName: building.name,
      photoUrl: building.photo ?? FLEET_PHOTO,
      currentRentCents: lease.rentCents,
      currentEndIso: PRE_RENEWAL_END[r.res] ?? lease.endIso,
      respondByIso: r.respondBy,
      signByIso: r.signBy,
      estOfferLabel: r.est ?? "",
      manager: managerFor(building),
      residents: household.map((x) => ({ id: x.id, name: x.fullName, email: x.email })),
      signed: Object.fromEntries(household.map((x) => [x.id, r.signed.includes(x.id) || r.stage === "completed"])),
      options: r.opts.map(([termMonths, rent]) => ({ termMonths, rentCents: $(rent) })),
      stage: r.stage,
      acceptedTermMonths: r.accepted,
      method: r.method,
      visit: r.visit ?? null,
      uploads: r.upload
        ? [{ version: 1, submittedAtIso: r.upload.at, files: [{ id: `${id}-file-1`, name: r.upload.name, mimeType: "application/pdf", sizeBytes: 1_840_000 }] }]
        : [],
      declineReason: r.declineReason ?? null,
      viewedAtIso: r.viewed ? `${r.viewed}T12:00` : null,
      updatedAtIso: r.created ?? `${DEMO_START_DATE}T09:00`,
    });
    return {
      id,
      leaseId,
      residentId: r.res,
      hasOffer: !!r.ref,
      offer,
      questions:
        r.res === "dr"
          ? [{ id: "Q-1", fromName: "Daniel Reyes", atIso: "2026-12-03T18:20", text: "Is parking included in the 24-month option?", reply: null }]
          : [],
      createdIso: r.created ?? null,
      createdBy: r.created ? "staff:mimi" : null,
    };
  });
}

/* ---------------- communication ---------------- */

function seedDocuments(): AdminDocument[] {
  const base = { version: 1, flag: "", visible: true, lead: false, source: "sample" as const, publicHref: null, fileName: null, sizeBytes: null, auto: false };
  return [
    { ...base, id: "D-1", group: "bld", title: "House rules & building policies", meta: "Apartment and common-area rules", buildings: "all", leaseId: null, updatedIso: "2026-01-12", downloads: 214, lead: true },
    { ...base, id: "D-2", group: "bld", title: "Move-in guide", meta: "Utilities, mail, packages and trash", buildings: "all", leaseId: null, updatedIso: "2025-09-03", downloads: 132 },
    { ...base, id: "D-3", group: "bld", title: "Amenity guidelines", meta: "Hours and booking rules for common spaces", buildings: "all", leaseId: null, updatedIso: "2026-03-18", downloads: 96 },
    { ...base, id: "D-4", group: "bld", title: "Emergency procedures", meta: "Fire safety and building contacts", buildings: "all", leaseId: null, updatedIso: "2025-11-02", downloads: 61, flag: "Keep handy" },
    { ...base, id: "D-5", group: "bld", title: "The Fleet Resident Lounge Agreement", meta: "Private events · v1 (draft for review)", buildings: ["the-fleet"], leaseId: null, updatedIso: "2026-11-27", downloads: 18, source: "public", publicHref: LOUNGE_AGREEMENT_PDF, fileName: "the-fleet-resident-lounge-agreement.pdf" },
    { ...base, id: "D-6", group: "lease", title: "Lease agreement", meta: "Unit 14C · signed Sep 1, 2025", buildings: null, leaseId: "lease-14c", updatedIso: "2025-09-01", downloads: 4 },
    { ...base, id: "D-7", group: "lease", title: "Receipt · Extra key KR-311", meta: "$50.00 · Visa •••• 4417", buildings: null, leaseId: "lease-14c", updatedIso: "2026-12-02", downloads: 1, auto: true },
    { ...base, id: "D-8", group: "lease", title: "Renewed lease (signed)", meta: "Unit 5C · 12 months from Jan 1, 2027", buildings: null, leaseId: "lease-bo", updatedIso: "2026-11-28", downloads: 2 },
    { ...base, id: "D-9", group: "lease", title: "Lease agreement", meta: "Unit 9A · signed Mar 1, 2025", buildings: null, leaseId: "lease-mk", updatedIso: "2025-03-01", downloads: 1 },
  ];
}

function seedAnnouncements(): AdminAnnouncement[] {
  const all = { buildings: "all" as const, floors: null };
  return [
    { id: "AN-12", category: "Rent policy", icon: "dollar", title: "Rent is due on the 1st of every month", description: "Rent not received within 5 days of the due date is charged a $50 late fee on your next statement.", dateLabel: "Pinned", featured: true, featuredAmount: "$50", audience: all, status: "published", publishIso: "2026-11-01", expireIso: null, sendEmail: false, readPct: 71 },
    { id: "AN-15", category: "Maintenance", icon: "drop", title: "Water shut-off · Tue, Dec 9, 10 AM – 2 PM", description: "Floors 10–16 for a scheduled riser repair. Please store water ahead of time.", dateLabel: "Dec 3", featured: false, featuredAmount: "", audience: { buildings: ["the-fleet"], floors: [10, 16] }, status: "published", publishIso: "2026-12-03", expireIso: "2026-12-10", sendEmail: true, readPct: 48 },
    { id: "AN-14", category: "Office hours", icon: "cal", title: "Management office closed Dec 25 and Jan 1", description: "Rent payments and portal requests still work as usual on holidays.", dateLabel: "Dec 2", featured: false, featuredAmount: "", audience: all, status: "published", publishIso: "2026-12-02", expireIso: "2027-01-02", sendEmail: false, readPct: 39 },
    { id: "AN-10", category: "Heat season", icon: "therm", title: "Heat is on through May 31", description: "No heat or hot water? Call the building team at (718) 963-0536.", dateLabel: "Oct 1", featured: false, featuredAmount: "", audience: all, status: "published", publishIso: "2026-10-01", expireIso: "2027-05-31", sendEmail: false, readPct: 82 },
    { id: "AN-16", category: "Event", icon: "cal", title: "Holiday package room hours", description: "Extended hours Dec 21–31: 7 AM – 10 PM.", dateLabel: "Dec 18", featured: false, featuredAmount: "", audience: { buildings: ["the-fleet"], floors: null }, status: "scheduled", publishIso: "2026-12-18", expireIso: "2027-01-01", sendEmail: false, readPct: 0 },
  ];
}

function seedFeedback(): AdminFeedback[] {
  const anon = { kind: "anonymous" as const };
  const res = (residentId: string) => ({ kind: "resident" as const, residentId });
  return [
    { id: "FB-88", buildingId: "the-fleet", rating: 4, topic: "Amenities", message: "The rooftop is great. It would help to have a few more evening slots on weekends.", createdIso: "2026-12-03", status: "new", sender: res("dr"), replies: [] },
    { id: "FB-87", buildingId: "the-fleet", rating: 2, topic: "Noise", message: "Construction noise on the 9th floor starts before 8 AM most days.", createdIso: "2026-12-02", status: "new", sender: anon, replies: [] },
    { id: "FB-86", buildingId: "99-fleet", rating: 5, topic: "Building team", message: "Front desk handled my package issue in minutes. Thank you!", createdIso: "2026-12-01", status: "in_review", sender: res("lw"), replies: [] },
    { id: "FB-85", buildingId: "inwood", rating: 3, topic: "Packages and mail", message: "Package room gets full by Friday evening.", createdIso: "2026-11-29", status: "new", sender: anon, replies: [] },
    { id: "FB-84", buildingId: "sunrose", rating: 4, topic: "Maintenance", message: "Heat fixed quickly after my request. Appreciated.", createdIso: "2026-11-26", status: "resolved", sender: res("tm"), replies: [] },
    { id: "FB-83", buildingId: "99-fleet", rating: 3, topic: "Amenities", message: "Gym treadmill #2 has been out of order for a week.", createdIso: "2026-11-22", status: "in_review", sender: res("ng"), replies: [] },
    { id: "FB-82", buildingId: "dome", rating: 5, topic: "Other", message: "Love the new lobby plants.", createdIso: "2026-11-18", status: "archived", sender: anon, replies: [] },
  ];
}

function seedOutbox(): AdminMessage[] {
  const m = (id: string, to: string, subject: string, source: string, createdIso: string, status: AdminMessage["status"], body: string): AdminMessage => ({ id, to, subject, body, source, createdIso, status, attempts: status === "failed" ? 1 : status === "not_sent" ? 1 : 0 });
  return [
    m("OB-7", "maya.klein@example.com", "Rent reminder: November rent is past due", "Rent", "2026-12-06T09:00", "not_sent", "Hi Maya,\n\nOur records show November rent is still open. Please reach out to the building team if you have questions.\n\n— The Fleet Brooklyn team"),
    m("OB-6", "jordan.taylor@example.com", "Card hold placed for Resident lounge · Dec 19", "Booking", "2026-12-04T08:41", "not_sent", "Your card has a hold of $1,150.00. You are only charged if staff approve the booking."),
    m("OB-5", "All residents · The Fleet Brooklyn floors 10–16", "Water shut-off · Tue, Dec 9", "Announcement", "2026-12-03T09:00", "not_sent", "Floors 10–16 for a scheduled riser repair. Please store water ahead of time."),
    m("OB-4", "daniel.reyes@example.com", "Your extra key payment was received", "Key", "2026-12-02T10:14", "not_sent", "We received $50.00 for 2 × apartment key. We'll let you know when they are ready for pickup."),
    m("OB-3", "liam.walsh@example.com", "We received your signed renewal", "Renewal", "2026-12-02T15:20", "not_sent", "Thanks, Liam. Our leasing team will review your upload and get back to you."),
    m("OB-2", "maya.klein@example.com", "Card hold placed for Resident lounge · Dec 12", "Booking", "2026-12-01T18:02", "not_sent", "Your card has a hold of $900.00. You are only charged if staff approve the booking."),
    m("OB-1", "chris.kim@example.com", "Activate your resident portal account", "Invite", "2026-11-30T11:00", "failed", "Welcome to the resident portal. Use this link to activate your account (demo link)."),
  ];
}

function seedAudit(): AdminAuditEntry[] {
  const a = (id: string, atIso: string, actor: string, entity: AdminAuditEntry["entity"], action: string, refId: string, buildingId: string, change: string | null = null): AdminAuditEntry => ({ id, atIso, actor, entity, action, refId, buildingId, change });
  return [
    a("AU-12", "2026-12-04T08:41", "resident:jt", "request", "Requested Resident lounge · Dec 19 (hold $1,150)", "BK-2038", "the-fleet"),
    a("AU-11", "2026-12-04T08:41", "stripe:webhook (simulated)", "payment", "payment_intent.amount_capturable_updated", "PAY-7790", "the-fleet", "pending_payment → authorized"),
    a("AU-10", "2026-12-04T07:55", "resident:tm", "request", "Started extra key checkout (2 × fob)", "KR-305", "sunrose"),
    a("AU-09", "2026-12-03T18:12", "resident:dr", "renewal", "Viewed renewal offer", "JG-REN-1042", "the-fleet"),
    a("AU-08", "2026-12-03T16:30", "resident:sp", "request", "Paid for 1 × building fob", "KR-310", "the-fleet", "pending_payment → paid_pending_pickup"),
    a("AU-07", "2026-12-03T09:00", "staff:mimi", "announcement", "Published “Water shut-off · Tue, Dec 9”", "AN-15", "the-fleet", "draft → published"),
    a("AU-06", "2026-12-02T15:20", "resident:lw", "renewal", "Uploaded signed lease", "JG-REN-1035", "99-fleet", "upload → upload_review"),
    a("AU-05", "2026-12-02T10:14", "resident:dr", "request", "Paid for 2 × apartment key", "KR-311", "the-fleet", "pending_payment → paid_pending_pickup"),
    a("AU-04", "2026-12-01T00:00", "system", "rent", "December rent charged to 13 leases", "2026-12", "all"),
    a("AU-03", "2026-11-30T14:05", "staff:frontdesk", "request", "Marked keys ready for pickup", "KR-309", "99-fleet", "paid_pending_pickup → ready_for_pickup"),
    a("AU-02", "2026-11-30T10:00", "staff:mimi", "renewal", "Offer created", "JG-REN-1042", "the-fleet", "not_due → offer"),
    a("AU-01", "2026-11-10T10:00", "staff:mimi", "renewal", "Offer created", "JG-REN-1039", "the-fleet", "not_due → offer"),
  ];
}

function seedStaff(): StaffUser[] {
  return DEMO_PROFILES.map((p, i) => ({ id: `SU-${i + 1}`, name: p.name, email: p.email, role: p.role, buildings: p.buildings, active: true, invitedIso: null }));
}

// TODO(client): confirm every policy value with the company. Demo parameters only.
export const DEFAULT_POLICIES: Policies = {
  bookingApprovalDays: 5,
  lateFeeCents: $(50),
  lateFeeGraceDays: 5,
  keySlaBusinessDays: 2,
  keyPriceCents: $(25),
  maxKeysPerRequest: 4,
  renewalLeadDays: 120,
};

function seedTemplates(): EmailTemplate[] {
  return [
    { id: "booking_approved", name: "Booking approved", subject: "Your {space} booking is approved", body: "Hi {name},\n\nYour booking for {space} on {date} is approved." },
    { id: "booking_declined", name: "Booking declined", subject: "Your {space} request was declined", body: "Hi {name},\n\nWe couldn't approve your {space} request. Reason: {reason}." },
    { id: "keys_ready", name: "Keys ready for pickup", subject: "Your keys are ready for pickup", body: "Hi {name},\n\nYour keys are ready at the front desk." },
    { id: "renewal_offer", name: "Renewal offer ready", subject: "Your renewal offer is ready", body: "Hi {name},\n\nYour lease renewal offer is ready in the resident portal." },
    { id: "esign_sent", name: "E-sign envelope sent", subject: "Sign your lease renewal", body: "Hi {name},\n\nYour renewal is ready to sign. Look for an e-mail from our e-sign provider." },
    { id: "rent_reminder", name: "Rent reminder", subject: "Rent reminder: {month} rent is open", body: "Hi {name},\n\nOur records show {month} rent is still open." },
  ];
}

/* ---------------- seed ---------------- */

export function createAdminSeed(): AdminState {
  const buildings = seedBuildings();
  const { leases, residents } = seedHouseholds();
  const units = seedUnits(buildings, leases);
  const buildingOf = (res: string) => leases.find((l) => l.id === leaseIdFor(res))!.buildingId;
  const bookings = seedBookings();
  const keys = seedKeys(buildingOf);
  return {
    version: ADMIN_STATE_VERSION,
    todayIso: DEMO_START_DATE,
    seq: 100,
    buildings,
    units,
    leases,
    residents,
    rent: seedRent(leases),
    payments: seedPayments(buildingOf, bookings, keys),
    bookings,
    keys,
    renewals: seedRenewals(buildings, leases, residents),
    documents: seedDocuments(),
    announcements: seedAnnouncements(),
    feedback: seedFeedback(),
    spaces: seedSpaces(),
    outbox: seedOutbox(),
    audit: seedAudit(),
    staff: seedStaff(),
    policies: { ...DEFAULT_POLICIES },
    templates: seedTemplates(),
  };
}

/** Sample rows for the CSV import preview (fictional). */
export const IMPORT_SAMPLE_CSV = `building,unit,first_name,last_name,email,phone,lease_start,lease_end,monthly_rent,account_number,is_primary
The Fleet Brooklyn,14C,Daniel,Reyes,daniel.reyes@example.com,(347) 555-0142,2025-09-01,2027-08-31,3250,JG-104827,true
The Fleet Brooklyn,10B,Olivia,Bennett,olivia.bennett@example.com,(347) 555-0101,2026-01-01,2026-12-31,3100,JG-104990,true
99 Fleet Place,7C,Nora,Grant,nora.grant@example.com,,2025-11-01,2027-10-31,3200,JG-104955,true
Sunrose Tower,4A,Marcus,Lee,marcus.lee@example,,2026-02-01,2027-01-31,abc,JG-407500,true
`;
