import "server-only";

// Everything the resident portal shows, built per request from the database for the
// signed-in resident (same shape the pages used with the old fixtures). UI wording and
// option lists stay in src/lib/data/portal-demo.ts (portalUiContent).

import { cache } from "react";
import { and, eq, inArray } from "drizzle-orm";
import { createAdminSeed } from "@/lib/data/admin-demo";
import { portalUiContent, type LoungeFact, type LoungeRule, type PortalDocumentItem, type PortalSpace, type PortalSpacePricing } from "@/lib/data/portal-demo";
import { residentPortalConfig } from "@/lib/data/residents";
import * as sel from "@/lib/admin/selectors";
import { addDays, addMonths, periodOf } from "@/lib/admin/time";
import type { AdminAnnouncement, AdminState } from "@/lib/admin/types";
import { redirect } from "next/navigation";
import { getSession, type ResidentSession } from "@/lib/auth/session";
import { getToday } from "@/lib/demo-clock";
import { formatDateNY, formatHour24, formatMoneyCents } from "@/lib/clock";
import { getDb } from "@/lib/db/client";
import { uid } from "@/lib/db/ids";
import { readWorld } from "@/lib/db/mappers/world";
import * as t from "@/lib/db/schema";
import { getDataMode } from "@/lib/env";
import type { PortalIconId } from "@/components/portal/icons/PortalIcons";
import type { AnnouncementItem, FeaturedAnnouncement } from "@/components/portal/AnnouncementsCard";

/** Canonical state for this request (one read, shared by layout and page). */
export const getWorldState = cache(async (): Promise<AdminState> => {
  if (getDataMode() === "memory") {
    const s = createAdminSeed();
    return { ...s, documents: s.documents.map((d) => ({ ...d, publicHref: null })) };
  }
  return (await readWorld(getDb())).state;
});

const ANNOUNCEMENT_ICON: Record<AdminAnnouncement["icon"], PortalIconId> = {
  drop: "droplet",
  cal: "calendar",
  therm: "thermometer",
  dollar: "dollar",
  mega: "megaphone",
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function telHref(phone: string): string {
  return `tel:+1${phone.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "")}`;
}

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
}

interface SpaceExtras {
  icon: string;
  hoursLabel: string;
  rules: { icon: string; title: string; description: string }[];
}

async function spaceExtras(spaceRefs: string[]): Promise<Map<string, SpaceExtras>> {
  if (!spaceRefs.length) return new Map();
  if (getDataMode() === "memory") {
    return new Map(spaceRefs.map((r) => [r, { icon: "lounge", hoursLabel: "", rules: [] }]));
  }
  const rows = await getDb()
    .select({ ref: t.spaces.ref, icon: t.spaces.icon, hoursLabel: t.spaces.hoursLabel, rules: t.spaces.rules })
    .from(t.spaces)
    .where(inArray(t.spaces.ref, spaceRefs));
  return new Map(rows.map((r) => [r.ref, { icon: r.icon, hoursLabel: r.hoursLabel, rules: r.rules }]));
}

async function readAnnouncementIds(residentRef: string, refs: string[]): Promise<Set<string>> {
  if (!refs.length || getDataMode() === "memory") return new Set();
  const rows = await getDb()
    .select({ ref: t.announcements.ref })
    .from(t.announcementReads)
    .innerJoin(t.announcements, eq(t.announcements.id, t.announcementReads.announcementId))
    .where(and(eq(t.announcementReads.residentId, uid("resident", residentRef)), inArray(t.announcements.ref, refs)));
  return new Set(rows.map((r) => r.ref));
}

function fill(text: string, vars: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? "");
}

export type PortalData = Awaited<ReturnType<typeof buildPortalData>>;

async function buildPortalData(session: ResidentSession) {
  const state = await getWorldState();
  const ctx = sel.residentContext(state, session.residentId);
  if (!ctx) throw new Error("Resident record not found");
  const { lease, building, resident } = ctx;
  const unit = `Unit ${ctx.unit}`;
  const today = await getToday();
  const policies = state.policies;

  /* rent */
  const charges = state.rent.filter((c) => c.leaseId === lease.id).sort((a, b) => a.period.localeCompare(b.period));
  const firstOpen = charges.find((c) => sel.chargeOutstanding(c) > 0);
  const nextDueIso = firstOpen ? `${firstOpen.period}-01` : `${addMonths(periodOf(today), 1)}-01`;
  const paymentHistory = charges
    .flatMap((c) =>
      c.payments.map((p) => ({
        id: p.id,
        dateIso: p.dateIso,
        description: `${MONTHS[Number(c.period.slice(5, 7)) - 1]} rent`,
        amountCents: p.amountCents,
        status: "Paid" as const,
      }))
    )
    .sort((a, b) => b.dateIso.localeCompare(a.dateIso));

  /* documents */
  const renewal = sel.renewalForLease(state, lease.id);
  const documents: PortalDocumentItem[] = sel.documentsForResident(state, resident.id).map((d) => ({
    id: d.id,
    group: d.group,
    title: d.title,
    meta: d.meta,
    ...(d.lead ? { lead: true } : {}),
    ...(d.flag ? { flag: d.flag } : {}),
    isPrivate: true,
  }));
  const activeRenewal = renewal?.hasOffer && !["completed", "declined", "not_due"].includes(renewal.offer.stage);
  if (activeRenewal) {
    documents.splice(documents.filter((d) => d.group === "lease").length, 0, {
      id: "lease-renewal-form",
      group: "lease",
      title: "Lease renewal form",
      meta: "Fill out, sign and upload in Lease renewal",
      linkHref: "/resident-portal/dashboard/renewal",
      linkLabel: "Go to Lease renewal",
      isPrivate: true,
    });
  }

  /* spaces */
  const buildingSpaces = state.spaces.filter((s) => s.buildingId === building.id && s.active);
  const extras = await spaceExtras(buildingSpaces.map((s) => s.id));
  const items: PortalSpace[] = buildingSpaces.map((s) => {
    const p = sel.currentPricing(state, s);
    const x = extras.get(s.id);
    const pricing: PortalSpacePricing | undefined = p
      ? {
          hourlyRateCents: p.hourlyRateCents,
          minHours: p.minHours,
          cleaningFeeCents: p.cleaningFeeCents,
          maxGuests: p.maxGuests,
          overtimeIncrementMinutes: p.overtimeMinutes,
          overtimeIncrementCents: p.overtimeCents,
          lateCancellationFeeCents: p.lateCancellationFeeCents,
          freeCancellationDays: p.freeCancellationDays,
          version: p.version,
        }
      : undefined;
    return {
      id: s.id as PortalSpace["id"],
      category: s.category,
      name: s.name,
      hoursLabel: x?.hoursLabel || `${formatHour24(s.openHour)} – ${formatHour24(s.closeHour)}`,
      openHour: s.openHour,
      closeHour: s.closeHour,
      icon: (x?.icon ?? "lounge") as PortalSpace["icon"],
      ...(pricing ? { pricing } : {}),
    };
  });
  const paid = items.find((s) => s.pricing);
  const paidRules = paid ? (extras.get(paid.id)?.rules ?? []) : [];
  let loungeFacts: LoungeFact[] = [];
  let loungeRules: LoungeRule[] = [];
  if (paid?.pricing) {
    const pr = paid.pricing;
    const close = formatHour24(paid.closeHour);
    loungeFacts = [
      { icon: "dollar", value: formatMoneyCents(pr.hourlyRateCents), label: "Per hour" },
      { icon: "hourglass", value: `${pr.minHours} hours`, label: `Minimum · ${formatMoneyCents(pr.hourlyRateCents * pr.minHours)}` },
      { icon: "sparkles", value: formatMoneyCents(pr.cleaningFeeCents), label: "Cleaning fee" },
      { icon: "users", value: String(pr.maxGuests), label: "Maximum guests" },
      { icon: "clock", value: close, label: "Firm closing time" },
      { icon: "calendar", value: `${pr.freeCancellationDays} days`, label: "Notice to cancel free" },
    ];
    const vars = {
      overtimeCents: formatMoneyCents(pr.overtimeIncrementCents, pr.overtimeIncrementCents % 100 !== 0),
      overtimeMinutes: String(pr.overtimeIncrementMinutes),
      lateFee: formatMoneyCents(pr.lateCancellationFeeCents),
      freeDays: String(pr.freeCancellationDays),
      close,
    };
    loungeRules = paidRules.map((r) => ({ icon: r.icon as LoungeRule["icon"], title: fill(r.title, vars), description: fill(r.description, vars) }));
  }
  const defaultSpace = paid ?? items[0];

  /* announcements */
  const visible = state.announcements.filter((a) => sel.announcementVisibleTo(state, a, resident.id));
  const featuredAnn = visible.find((a) => a.featured);
  const featured: FeaturedAnnouncement | null = featuredAnn
    ? {
        badge: `Important · ${featuredAnn.category}`,
        amount: featuredAnn.featuredAmount,
        amountNoteLine1: "Late fee after",
        amountNoteLine2: `the ${ordinal(policies.lateFeeGraceDays)} day`,
        title: featuredAnn.title,
        description: featuredAnn.description,
        nextDueLabel: formatDateNY(nextDueIso),
        autopayNote: lease.autopay ? "Autopay on" : "Autopay off",
      }
    : null;
  const others = visible.filter((a) => a !== featuredAnn);
  const read = await readAnnouncementIds(resident.id, others.map((a) => a.id));
  const announcementItems: AnnouncementItem[] = others.map((a) => ({
    id: a.id,
    icon: ANNOUNCEMENT_ICON[a.icon],
    category: a.category,
    title: a.title,
    description: a.description,
    dateLabel: a.dateLabel,
    unread: !read.has(a.id),
  }));

  const household = sel.household(state, lease.id);
  const bank = lease.bankLabel ? lease.bankLabel.charAt(0).toLowerCase() + lease.bankLabel.slice(1) : "bank account on file";

  return {
    todayIso: today,
    leaseId: lease.id,
    accountNumber: lease.accountNumber,
    building: { id: building.id, name: building.name, unit, photoUrl: building.photo ?? "/images/portal/the-fleet-brooklyn.jpg", photoAlt: building.name },
    primaryResident: {
      id: resident.id,
      firstName: resident.fullName.split(" ")[0],
      fullName: resident.fullName,
      initials: sel.initials(resident.fullName),
      email: resident.email ?? "",
    },
    residents: household.map((r) => ({ id: r.id, name: r.fullName, initials: sel.initials(r.fullName), email: r.email ?? "" })),
    buildingTeam: {
      phone: building.teamPhone,
      phoneHref: telHref(building.teamPhone),
      email: building.teamEmail,
      emailHref: `mailto:${building.teamEmail}`,
      manageGoUrl: residentPortalConfig.portalUrl,
    },
    lease: {
      monthlyRentCents: lease.rentCents,
      currentEndIso: lease.endIso,
      currentEndLabel: formatDateNY(lease.endIso),
      nextDueIso,
      bankLabel: bank,
      autopayEnabled: lease.autopay,
      balanceCents: sel.leaseBalance(state, lease.id),
    },
    paymentHistory,
    documents,
    keys: {
      ...portalUiContent.keys,
      feePerKeyCents: policies.keyPriceCents,
      maxQty: policies.maxKeysPerRequest,
      pickupWindowLabel: `ready in ${policies.keySlaBusinessDays} business days`,
    },
    spaces: {
      ...portalUiContent.spaces,
      defaultSpaceId: defaultSpace?.id ?? null,
      defaultDateIso: addDays(today, 7),
      items,
      loungeFacts,
      loungeRules,
    },
    feedback: portalUiContent.feedback,
    announcements: { featured, items: announcementItems },
    policies,
  };
}

/** Portal data for the signed-in resident (cached for the request). */
export const loadPortalData = cache(async (session: ResidentSession) => buildPortalData(session));

/** Session + portal data for a dashboard page; sends signed-out visitors to the login. */
export async function requirePortalPage(): Promise<{ session: ResidentSession; data: PortalData }> {
  const session = await getSession();
  if (!session) redirect("/resident-portal/login");
  return { session, data: await loadPortalData(session) };
}
