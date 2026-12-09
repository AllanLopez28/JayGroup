import "server-only";

// Reads every table and builds the AdminState the staff panel (and the portal views)
// work on. Internal UUIDs never leave this layer: the state uses the readable refs.

import { asc, sql } from "drizzle-orm";
import { ADMIN_STATE_VERSION } from "@/lib/admin/types";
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
  AdminRenewal,
  AdminResident,
  AdminSpace,
  AdminState,
  AdminUnit,
  BookingQuote,
  EmailTemplate,
  Policies,
  RentCharge,
  StaffUser,
} from "@/lib/admin/types";
import { DEFAULT_POLICIES } from "@/lib/data/admin-demo";
import * as t from "@/lib/db/schema";
import type { DbOrTx } from "@/lib/db/tx";
import { rowsOf } from "@/lib/db/tx";
import { KEY_TYPE_LABEL, RENT_METHOD_LABEL, cardLabel, initialsOf } from "@/lib/db/mappers/labels";
import { dateToNyDate, dateToNyLocal } from "@/lib/db/tz";
import type { RenewalOffer, RenewalStage, SigningMethod } from "@/lib/renewals/types";

export const FALLBACK_PHOTO = "/images/portal/the-fleet-brooklyn.jpg";
const LABEL: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" };

export function fmtLabel(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", LABEL).format(new Date(Date.UTC(y, m - 1, d, 12)));
}

/** Extra data the writer needs but the client never sees. */
export interface WorldMeta {
  /** payment ref → version read with the state (optimistic concurrency). */
  paymentVersions: Map<string, number>;
}

export interface World {
  state: AdminState;
  meta: WorldMeta;
}

/** Trailing number of a ref (BK-2041 → 2041), for "newest first" lists. */
export function refNumber(ref: string): number {
  const m = /(\d+)$/.exec(ref);
  return m ? Number(m[1]) : 0;
}

const byRefDesc = <T extends { id: string }>(a: T, b: T) => refNumber(b.id) - refNumber(a.id) || b.id.localeCompare(a.id);

const local = (d: Date | null | undefined) => (d ? dateToNyLocal(d) : null);
const nyDate = (d: Date | null | undefined) => (d ? dateToNyDate(d) : null);

export async function readSeq(db: DbOrTx): Promise<number> {
  const rows = rowsOf<{ last_value: string | number; is_called: boolean }>(
    await db.execute(sql`select last_value, is_called from app.ref_seq`)
  );
  const r = rows[0];
  const last = Number(r.last_value);
  return r.is_called ? last : last - 1;
}

export async function readWorld(db: DbOrTx): Promise<World> {
  const [
    buildingRows,
    unitRows,
    leaseRows,
    residentRows,
    lrRows,
    accountRows,
    chargeRows,
    rentPayRows,
    paymentRows,
    payEventRows,
    spaceRows,
    priceRows,
    agreementRows,
    blockedRows,
    bookingRows,
    checklistRows,
    bookingNoteRows,
    keyRows,
    keyNoteRows,
    offerRows,
    optionRows,
    signingRows,
    signerRows,
    visitRows,
    uploadRows,
    uploadFileRows,
    questionRows,
    documentRows,
    docBuildingRows,
    annRows,
    annAudRows,
    feedbackRows,
    replyRows,
    outboxRows,
    auditRows,
    staffRows,
    accessRows,
    templateRows,
    settingRows,
    seq,
  ] = await Promise.all([
    db.select().from(t.buildings).orderBy(asc(t.buildings.position), asc(t.buildings.ref)),
    db.select().from(t.units),
    db.select().from(t.leases).orderBy(asc(t.leases.createdAt), asc(t.leases.ref)),
    db.select().from(t.residents).orderBy(asc(t.residents.createdAt), asc(t.residents.ref)),
    db.select().from(t.leaseResidents).orderBy(asc(t.leaseResidents.position)),
    db.select().from(t.portalAccounts),
    db.select().from(t.rentCharges),
    db.select().from(t.rentPayments).orderBy(asc(t.rentPayments.position)),
    db.select().from(t.payments),
    db.select().from(t.paymentEvents).orderBy(asc(t.paymentEvents.position)),
    db.select().from(t.spaces).orderBy(asc(t.spaces.position), asc(t.spaces.ref)),
    db.select().from(t.spacePriceVersions).orderBy(asc(t.spacePriceVersions.version)),
    db.select().from(t.spaceAgreements).orderBy(asc(t.spaceAgreements.createdOn), asc(t.spaceAgreements.version)),
    db.select().from(t.spaceBlockedDates).orderBy(asc(t.spaceBlockedDates.blockedOn)),
    db.select().from(t.bookings),
    db.select().from(t.bookingChecklistItems),
    db.select().from(t.bookingNotes).orderBy(asc(t.bookingNotes.position)),
    db.select().from(t.keyRequests),
    db.select().from(t.keyRequestNotes).orderBy(asc(t.keyRequestNotes.position)),
    db.select().from(t.renewalOffers),
    db.select().from(t.renewalOfferOptions).orderBy(asc(t.renewalOfferOptions.termMonths)),
    db.select().from(t.renewalSignings),
    db.select().from(t.renewalSigners).orderBy(asc(t.renewalSigners.position)),
    db.select().from(t.renewalVisits),
    db.select().from(t.renewalUploads).orderBy(asc(t.renewalUploads.version)),
    db.select().from(t.renewalUploadFiles).orderBy(asc(t.renewalUploadFiles.position)),
    db.select().from(t.renewalQuestions).orderBy(asc(t.renewalQuestions.askedAt)),
    db.select().from(t.documents),
    db.select().from(t.documentBuildings),
    db.select().from(t.announcements),
    db.select().from(t.announcementAudiences),
    db.select().from(t.feedback),
    db.select().from(t.feedbackReplies).orderBy(asc(t.feedbackReplies.position)),
    db.select().from(t.outbox),
    db.select().from(t.auditLog),
    db.select().from(t.staffUsers).orderBy(asc(t.staffUsers.position), asc(t.staffUsers.createdAt)),
    db.select().from(t.staffBuildingAccess),
    db.select().from(t.emailTemplates).orderBy(asc(t.emailTemplates.position)),
    db.select().from(t.settings),
    readSeq(db),
  ]);

  const refOf = <R extends { id: string; ref: string }>(rows: R[]) => new Map(rows.map((r) => [r.id, r.ref]));
  const bRef = refOf(buildingRows);
  const uRef = refOf(unitRows);
  const lRef = refOf(leaseRows);
  const rRef = refOf(residentRows);
  const sRef = refOf(spaceRows);
  const kRef = refOf(keyRows);
  const bkRef = refOf(bookingRows);
  const need = (m: Map<string, string>, id: string | null, what: string): string => {
    const v = id ? m.get(id) : undefined;
    if (!v) throw new Error(`Dangling ${what} reference`);
    return v;
  };

  /* ---------- property ---------- */

  const buildings: AdminBuilding[] = buildingRows.map((b) => ({
    id: b.ref,
    name: b.name,
    hood: b.hood,
    address: b.address,
    photo: b.photo,
    inDevelopment: b.inDevelopment,
    sampleUnits: b.sampleUnits,
    managerName: b.managerName,
    teamPhone: b.teamPhone,
    teamEmail: b.teamEmail,
  }));
  const bPos = new Map(buildings.map((b, i) => [b.id, i]));

  const units: AdminUnit[] = unitRows
    .map((u) => ({
      id: u.ref,
      buildingId: need(bRef, u.buildingId, "building"),
      label: u.label,
      floor: u.floor,
      status: u.status,
      leaseId: u.currentLeaseId ? (lRef.get(u.currentLeaseId) ?? null) : null,
    }))
    .sort((a, c) => (bPos.get(a.buildingId)! - bPos.get(c.buildingId)!) || a.floor - c.floor || a.label.localeCompare(c.label));

  const leases: AdminLease[] = leaseRows.map((l) => ({
    id: l.ref,
    buildingId: need(bRef, l.buildingId, "building"),
    unitId: need(uRef, l.unitId, "unit"),
    accountNumber: l.accountNumber,
    startIso: l.startDate,
    endIso: l.endDate,
    rentCents: l.monthlyRentCents,
    depositCents: l.securityDepositCents,
    autopay: l.autopay,
    bankLabel: l.bankLabel,
    status: l.status,
  }));
  const lPos = new Map(leases.map((l, i) => [l.id, i]));

  const membership = new Map(lrRows.map((m) => [m.residentId, m]));
  const account = new Map(accountRows.map((a) => [a.residentId, a]));
  const residents: AdminResident[] = residentRows
    .filter((r) => membership.has(r.id))
    .map((r) => {
      const m = membership.get(r.id)!;
      const acc = account.get(r.id);
      return {
        id: r.ref,
        leaseId: need(lRef, m.leaseId, "lease"),
        isPrimary: m.role === "primary",
        fullName: r.fullName,
        email: r.email,
        phone: r.phone,
        portal: acc?.status ?? "invited",
        lastVisitIso: acc?.lastVisitOn ?? null,
      };
    });

  /* ---------- rent ---------- */

  const payByCharge = new Map<string, typeof rentPayRows>();
  for (const p of rentPayRows) {
    const list = payByCharge.get(p.chargeId) ?? [];
    list.push(p);
    payByCharge.set(p.chargeId, list);
  }
  const rent: RentCharge[] = chargeRows
    .map((c) => ({
      id: c.ref,
      leaseId: need(lRef, c.leaseId, "lease"),
      period: c.period,
      rentCents: c.rentCents,
      lateFeeCents: c.lateFeeCents,
      waivedReason: c.lateFeeWaived ? c.waivedReason : null,
      payments: (payByCharge.get(c.id) ?? []).map((p) => ({
        id: p.ref,
        amountCents: p.amountCents,
        dateIso: p.paidOn,
        method: RENT_METHOD_LABEL[p.method],
      })),
    }))
    .sort((a, b) => a.period.localeCompare(b.period) || (lPos.get(a.leaseId) ?? 0) - (lPos.get(b.leaseId) ?? 0));

  /* ---------- card payments ---------- */

  const eventsByPayment = new Map<string, typeof payEventRows>();
  for (const e of payEventRows) {
    const list = eventsByPayment.get(e.paymentId) ?? [];
    list.push(e);
    eventsByPayment.set(e.paymentId, list);
  }
  const paymentVersions = new Map<string, number>();
  const payments: AdminPayment[] = paymentRows
    .map((p) => {
      paymentVersions.set(p.ref, p.version);
      return {
        id: p.ref,
        purpose: p.purpose,
        requestId: p.keyRequestId ? need(kRef, p.keyRequestId, "key request") : need(bkRef, p.bookingId, "booking"),
        residentId: need(rRef, p.residentId, "resident"),
        buildingId: need(bRef, p.buildingId, "building"),
        amountCents: p.amountCents,
        refundedCents: p.refundedCents,
        status: p.status,
        cardLabel: cardLabel(p.cardBrand, p.cardLast4),
        createdIso: dateToNyDate(p.createdAt),
        approvalDeadline: local(p.approvalDeadline),
        needsReview: p.needsReview,
        lineItems: (p.lineItems ?? []).map((li) => ({ label: li.label, amountCents: li.unitAmountCents * li.quantity })),
        events: (eventsByPayment.get(p.id) ?? []).map((e, i) => ({
          atIso: dateToNyLocal(e.occurredAt),
          label: e.label,
          ref: e.ref ?? e.stripeEventId ?? `evt_${p.ref.replace(/^PAY-/, "")}_${i + 1}`,
        })),
      } satisfies AdminPayment;
    })
    .sort(byRefDesc);

  /** Latest payment of each request (a retried checkout reuses the same payment). */
  const paymentOf = new Map<string, string>();
  for (const p of [...paymentRows].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())) {
    const owner = p.keyRequestId ?? p.bookingId;
    if (owner) paymentOf.set(owner, p.ref);
  }

  /* ---------- spaces & bookings ---------- */

  const spaces: AdminSpace[] = spaceRows.map((s) => ({
    id: s.ref,
    buildingId: need(bRef, s.buildingId, "building"),
    category: s.category,
    name: s.name,
    openHour: s.openHour,
    closeHour: s.closeHour,
    active: s.active,
    pricing: priceRows
      .filter((p) => p.spaceId === s.id)
      .map((p) => ({
        version: p.version,
        effectiveIso: p.effectiveOn,
        hourlyRateCents: p.hourlyRateCents,
        minHours: p.minHours,
        cleaningFeeCents: p.cleaningFeeCents,
        maxGuests: p.maxGuests,
        overtimeMinutes: p.overtimeMinutes,
        overtimeCents: p.overtimeCents,
        lateCancellationFeeCents: p.lateCancellationFeeCents,
        freeCancellationDays: p.freeCancellationDays,
      })),
    agreements: agreementRows
      .filter((a) => a.spaceId === s.id)
      .map((a) => ({ version: a.version, status: a.status, createdIso: a.createdOn, fileName: a.fileName })),
    blocked: blockedRows.filter((b) => b.spaceId === s.id).map((b) => ({ dateIso: b.blockedOn, reason: b.reason })),
  }));

  const bookings: AdminBooking[] = bookingRows
    .map((b) => {
      const quote: BookingQuote | null =
        b.pricingVersion !== null
          ? {
              pricingVersion: b.pricingVersion,
              hourlyRateCents: b.hourlyRateCents ?? 0,
              hours: b.quotedHours ?? b.durationHours,
              rentalCents: b.rentalCents ?? 0,
              cleaningCents: b.cleaningCents ?? 0,
              totalCents: b.totalCents ?? 0,
              lateCancellationFeeCents: b.lateCancellationFeeCents ?? 0,
              freeCancellationDays: b.freeCancellationDays ?? 0,
            }
          : null;
      const checklist: Record<string, boolean> = {};
      for (const c of checklistRows) if (c.bookingId === b.id) checklist[c.item] = c.done;
      return {
        id: b.ref,
        residentId: need(rRef, b.residentId, "resident"),
        buildingId: need(bRef, b.buildingId, "building"),
        spaceId: need(sRef, b.spaceId, "space"),
        dateIso: b.eventDate,
        startHour: b.startHour,
        durationHours: b.durationHours,
        guests: b.guests,
        status: b.status,
        quote,
        agreement:
          b.agreementVersion && b.agreementAcceptedAt
            ? { version: b.agreementVersion, acceptedIso: dateToNyDate(b.agreementAcceptedAt) }
            : null,
        paymentId: paymentOf.get(b.id) ?? null,
        approvalDeadline: local(b.approvalDeadline),
        declineReason: b.declineReason,
        createdIso: dateToNyLocal(b.createdAt),
        checklist,
        notes: bookingNoteRows.filter((n) => n.bookingId === b.id).map((n) => n.body),
      } satisfies AdminBooking;
    })
    .sort(byRefDesc);

  const keys: AdminKeyRequest[] = keyRows
    .map((k) => ({
      id: k.ref,
      residentId: need(rRef, k.residentId, "resident"),
      buildingId: need(bRef, k.buildingId, "building"),
      keyType: KEY_TYPE_LABEL[k.keyType],
      quantity: k.quantity,
      unitPriceCents: k.unitPriceCents,
      totalCents: k.totalCents,
      status: k.status,
      requestedIso: dateToNyDate(k.createdAt),
      paidIso: nyDate(k.paidAt),
      paymentId: paymentOf.get(k.id) ?? null,
      pickedUpBy: k.pickedUpBy,
      notes: keyNoteRows.filter((n) => n.keyRequestId === k.id).map((n) => n.body),
    }))
    .sort(byRefDesc);

  /* ---------- renewals ---------- */

  const buildingById = new Map(buildingRows.map((b) => [b.id, b]));
  const unitById = new Map(unitRows.map((u) => [u.id, u]));
  const leaseById = new Map(leaseRows.map((l) => [l.id, l]));

  const renewals: AdminRenewal[] = offerRows
    .map((o) => {
      const lease = leaseById.get(o.leaseId)!;
      const building = buildingById.get(lease.buildingId)!;
      const unit = unitById.get(lease.unitId)!;
      const offer = buildOfferFromRows(o, {
        leaseRef: lease.ref,
        unitLabel: unit.label,
        buildingName: building.name,
        photoUrl: building.photo ?? FALLBACK_PHOTO,
        options: optionRows.filter((x) => x.offerId === o.id),
        signing: signingRows.find((s) => s.offerId === o.id && s.isCurrent) ?? null,
        signers: signerRows,
        visits: visitRows,
        uploads: uploadRows,
        files: uploadFileRows,
        residentRef: (id) => need(rRef, id, "resident"),
      });
      return {
        id: o.ref,
        leaseId: lease.ref,
        residentId: need(rRef, o.residentId, "resident"),
        hasOffer: o.hasOffer,
        offer,
        questions: questionRows
          .filter((q) => q.offerId === o.id)
          .map((q) => ({
            id: q.ref,
            fromName: q.fromName,
            atIso: dateToNyLocal(q.askedAt),
            text: q.body,
            reply: q.replyAt && q.replyBy && q.replyBody ? { atIso: dateToNyLocal(q.replyAt), by: q.replyBy, text: q.replyBody } : null,
          })),
        createdIso: local(o.createdAt),
        createdBy: o.createdBy,
      } satisfies AdminRenewal;
    })
    .sort((a, b) => Number(b.hasOffer) - Number(a.hasOffer) || refNumber(b.id) - refNumber(a.id) || a.id.localeCompare(b.id));

  /* ---------- communication ---------- */

  const documents: AdminDocument[] = [...documentRows]
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || refNumber(a.ref) - refNumber(b.ref))
    .map((d) => ({
      id: d.ref,
      group: d.scope === "lease" ? "lease" : "bld",
      title: d.title,
      meta: d.meta,
      buildings:
        d.scope === "lease"
          ? null
          : d.allBuildings
            ? "all"
            : docBuildingRows.filter((x) => x.documentId === d.id).map((x) => need(bRef, x.buildingId, "building")),
      leaseId: d.leaseId ? need(lRef, d.leaseId, "lease") : null,
      updatedIso: d.updatedOn,
      version: d.version,
      flag: d.flag,
      visible: d.visible,
      downloads: d.downloads,
      lead: d.lead,
      source: d.source,
      publicHref: null,
      fileName: d.fileName,
      sizeBytes: d.bytes,
      auto: d.auto,
    }));

  const announcements: AdminAnnouncement[] = [...annRows]
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .map((a) => ({
      id: a.ref,
      category: a.category,
      icon: a.icon,
      title: a.title,
      description: a.description,
      dateLabel: a.dateLabel,
      featured: a.featured,
      featuredAmount: a.featuredAmount,
      audience: {
        buildings: a.allBuildings
          ? "all"
          : annAudRows.filter((x) => x.announcementId === a.id).map((x) => need(bRef, x.buildingId, "building")),
        floors: a.floorMin !== null && a.floorMax !== null ? [a.floorMin, a.floorMax] : null,
      },
      status: a.status,
      publishIso: a.publishOn,
      expireIso: a.expireOn,
      sendEmail: a.sendEmail,
      readPct: a.readPct,
    }));

  const feedback: AdminFeedback[] = feedbackRows
    .map((f) => ({
      id: f.ref,
      buildingId: need(bRef, f.buildingId, "building"),
      rating: f.rating,
      topic: f.topic,
      message: f.message,
      createdIso: dateToNyDate(f.createdAt),
      status: f.status,
      sender: f.anonymous || !f.residentId ? ({ kind: "anonymous" } as const) : ({ kind: "resident", residentId: need(rRef, f.residentId, "resident") } as const),
      replies: replyRows
        .filter((r) => r.feedbackId === f.id)
        .map((r) => ({ atIso: dateToNyLocal(r.repliedAt), by: r.repliedBy, text: r.body })),
    }))
    .sort(byRefDesc);

  const outbox: AdminMessage[] = outboxRows
    .map((m) => ({
      id: m.ref,
      to: m.toAddress,
      subject: m.subject,
      body: m.body,
      source: m.source,
      createdIso: dateToNyLocal(m.createdAt),
      status: m.status,
      attempts: m.attempts,
    }))
    .sort(byRefDesc);

  const audit: AdminAuditEntry[] = auditRows
    .map((a) => ({
      id: a.ref,
      atIso: dateToNyLocal(a.at),
      actor: a.actor,
      entity: a.entity,
      refId: a.targetRef,
      action: a.action,
      change: a.change,
      buildingId: a.buildingId ? (bRef.get(a.buildingId) ?? "all") : "all",
    }))
    .sort((a, b) => b.atIso.localeCompare(a.atIso) || refNumber(b.id) - refNumber(a.id));

  const staff: StaffUser[] = staffRows.map((s) => ({
    id: s.ref,
    name: s.name,
    email: s.email,
    role: s.role,
    buildings: s.allBuildings ? "all" : accessRows.filter((a) => a.staffId === s.id).map((a) => need(bRef, a.buildingId, "building")),
    active: s.active,
    invitedIso: s.invitedOn,
  }));

  const templates: EmailTemplate[] = templateRows.map((x) => ({ id: x.id, name: x.name, subject: x.subject, body: x.body }));

  const setting = (key: string) => settingRows.find((s) => s.key === key)?.value;
  const policies = { ...DEFAULT_POLICIES, ...((setting("policies") as Partial<Policies> | undefined) ?? {}) };
  const todayIso = String((setting("demo_clock") as { todayIso?: string } | undefined)?.todayIso ?? "2026-12-04");

  const state: AdminState = {
    version: ADMIN_STATE_VERSION,
    todayIso,
    seq,
    buildings,
    units,
    leases,
    residents,
    rent,
    payments,
    bookings,
    keys,
    renewals,
    documents,
    announcements,
    feedback,
    spaces,
    outbox,
    audit,
    staff,
    policies,
    templates,
  };
  return { state, meta: { paymentVersions } };
}

/* ---------------- renewal aggregate ---------------- */

type OfferRow = typeof t.renewalOffers.$inferSelect;

export interface OfferParts {
  leaseRef: string;
  unitLabel: string;
  buildingName: string;
  photoUrl: string;
  options: (typeof t.renewalOfferOptions.$inferSelect)[];
  signing: typeof t.renewalSignings.$inferSelect | null;
  signers: (typeof t.renewalSigners.$inferSelect)[];
  visits: (typeof t.renewalVisits.$inferSelect)[];
  uploads: (typeof t.renewalUploads.$inferSelect)[];
  files: (typeof t.renewalUploadFiles.$inferSelect)[];
  residentRef: (id: string) => string;
}

export function buildOfferFromRows(o: OfferRow, p: OfferParts): RenewalOffer {
  const signing = p.signing;
  const signers = signing
    ? p.signers
        .filter((s) => s.signingId === signing.id)
        .map((s) => ({
          residentId: p.residentRef(s.residentId),
          name: s.name,
          initials: s.initials || initialsOf(s.name),
          email: s.email,
          signed: s.signed,
          reminderSent: s.reminderSent,
        }))
    : [];
  const visit = signing ? p.visits.find((v) => v.signingId === signing.id) : undefined;
  const uploads = signing
    ? p.uploads
        .filter((u) => u.signingId === signing.id)
        .map((u) => ({
          version: u.version,
          submittedAtIso: dateToNyLocal(u.submittedAt),
          files: p.files
            .filter((f) => f.uploadId === u.id)
            .map((f) => ({ id: f.id, name: f.name, mimeType: f.mime, sizeBytes: f.bytes })),
        }))
    : [];
  return {
    id: o.offerKey,
    ref: o.ref,
    leaseId: p.leaseRef,
    unit: `Unit ${p.unitLabel}`,
    building: p.buildingName,
    photoUrl: p.photoUrl,
    currentRentCents: o.currentRentCents,
    currentEndIso: o.currentEndDate,
    currentEndLabel: fmtLabel(o.currentEndDate),
    respondByIso: o.respondBy ?? "",
    signByIso: o.signBy ?? "",
    estOfferLabel: o.estOfferLabel,
    manager: {
      name: o.managerName,
      initials: o.managerInitials,
      role: o.managerRole,
      phone: o.managerPhone,
      email: o.managerEmail,
    },
    residents: signers.map((s) => ({ id: s.residentId, name: s.name, initials: s.initials, email: s.email })),
    options: p.options.map((x) => ({
      termMonths: x.termMonths as 12 | 24,
      monthlyRentCents: x.monthlyRentCents,
      startIso: x.startDate,
      endIso: x.endDate,
      startLabel: x.startLabel,
      endLabel: x.endLabel,
      fixedUntilLabel: x.fixedUntilLabel,
    })),
    stage: o.stage as RenewalStage,
    selectedTermMonths: (o.selectedTermMonths as 12 | 24 | null) ?? null,
    acceptedTermMonths: (o.acceptedTermMonths as 12 | 24 | null) ?? null,
    acceptedRentCents: o.acceptedRentCents,
    method: (o.method as SigningMethod | null) ?? null,
    signing: {
      signers,
      visit: visit
        ? {
            dateIso: visit.visitDate,
            windowStart: visit.windowStart,
            windowLabel: visit.windowLabel,
            phone: visit.phone,
            language: visit.language,
            attendeeIds: visit.attendeeRefs,
            notes: visit.notes,
          }
        : null,
      uploads,
      changeReasons: signing?.changeReasons ?? [],
      changeComment: signing?.changeComment ?? null,
    },
    declineReason: o.declineReason,
    viewedAtIso: local(o.viewedAt),
    updatedAtIso: dateToNyLocal(o.updatedAt),
  };
}
