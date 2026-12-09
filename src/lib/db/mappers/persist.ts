import "server-only";

// Writes the difference between two AdminState snapshots to the tables. The admin runs a
// pure command on the state read inside the transaction, then only what changed is
// written here (added / changed / deleted, by id per collection). The seed uses the same
// path with an empty "before" state.

import { and, eq, inArray, notInArray, sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import type {
  AdminAnnouncement,
  AdminBooking,
  AdminDocument,
  AdminFeedback,
  AdminKeyRequest,
  AdminPayment,
  AdminRenewal,
  AdminResident,
  AdminSpace,
  AdminState,
  RentCharge,
  StaffUser,
} from "@/lib/admin/types";
import * as t from "@/lib/db/schema";
import { uid } from "@/lib/db/ids";
import type { Tx } from "@/lib/db/tx";
import { initialsOf, keyTypeFromLabel, parseCardLabel, rentMethodFromLabel } from "@/lib/db/mappers/labels";
import type { WorldMeta } from "@/lib/db/mappers/world";
import { nyLocalToDate, parseStamp } from "@/lib/db/tz";

/** Someone else changed the same record first (optimistic concurrency). */
export class ConflictError extends Error {
  constructor(what: string) {
    super(`${what} changed in the meantime. Reload and try again.`);
    this.name = "ConflictError";
  }
}

export interface PersistOptions {
  /** Audit actor for side rows (refunds). */
  actor: string;
  /** Reason typed with a refund, if the command took one. */
  refundReason?: string | null;
  /**
   * Seed only: base instant for created_at so list order matches the seed order
   * (newest-first lists get base − i seconds, oldest-first lists base + i seconds).
   */
  seedBase?: Date;
}

interface Diff<T> {
  added: T[];
  changed: { before: T; after: T }[];
  removed: T[];
}

function diff<T extends { id: string }>(before: readonly T[], after: readonly T[]): Diff<T> {
  const prev = new Map(before.map((x) => [x.id, x]));
  const next = new Set(after.map((x) => x.id));
  const out: Diff<T> = { added: [], changed: [], removed: [] };
  for (const a of after) {
    const b = prev.get(a.id);
    if (!b) out.added.push(a);
    else if (JSON.stringify(b) !== JSON.stringify(a)) out.changed.push({ before: b, after: a });
  }
  for (const b of before) if (!next.has(b.id)) out.removed.push(b);
  return out;
}

const stamp = (local: string | null | undefined): Date | null => (local ? parseStamp(local) : null);
const dateOrNull = (iso: string | null | undefined): string | null => (iso ? iso : null);

/**
 * Keeps the stored instant when it still matches the (minute- or day-precision) value the
 * state carries, so an unrelated edit never truncates a precise timestamp.
 */
function keepStamp(col: AnyPgColumn, local: string | null | undefined): SQL | null {
  if (!local) return null;
  const fmt = local.length > 10 ? 'YYYY-MM-DD"T"HH24:MI' : "YYYY-MM-DD";
  const name = sql.identifier(col.name);
  return sql`case when ${name} is not null and to_char(${name} at time zone 'America/New_York', ${fmt}) = ${local} then ${name} else ${parseStamp(local).toISOString()}::timestamptz end`;
}

const buildingUid = (ref: string) => uid("building", ref);
const buildingOrNull = (ref: string | "all") => (ref === "all" ? null : buildingUid(ref));

function unsupportedDelete(what: string, removed: { id: string }[]) {
  if (removed.length) throw new Error(`Deleting ${what} is not supported (${removed.map((x) => x.id).join(", ")})`);
}

export async function writeWorldDiff(tx: Tx, before: AdminState, after: AdminState, meta: WorldMeta, opts: PersistOptions): Promise<void> {
  const seedAt = (i: number, newestFirst: boolean): Date | undefined =>
    opts.seedBase ? new Date(opts.seedBase.getTime() + (newestFirst ? -i : i) * 1000) : undefined;

  /* ---------- buildings ---------- */
  const bd = diff(before.buildings, after.buildings);
  unsupportedDelete("buildings", bd.removed);
  for (const b of bd.added) {
    await tx.insert(t.buildings).values({
      id: buildingUid(b.id),
      ref: b.id,
      name: b.name,
      hood: b.hood,
      address: b.address,
      photo: b.photo,
      inDevelopment: b.inDevelopment,
      sampleUnits: b.sampleUnits,
      managerName: b.managerName,
      teamPhone: b.teamPhone,
      teamEmail: b.teamEmail,
      position: after.buildings.indexOf(b),
    });
  }
  for (const { after: b } of bd.changed) {
    await tx
      .update(t.buildings)
      .set({
        name: b.name,
        hood: b.hood,
        address: b.address,
        photo: b.photo,
        inDevelopment: b.inDevelopment,
        sampleUnits: b.sampleUnits,
        managerName: b.managerName,
        teamPhone: b.teamPhone,
        teamEmail: b.teamEmail,
      })
      .where(eq(t.buildings.id, buildingUid(b.id)));
  }

  /* ---------- staff ---------- */
  const sd = diff(before.staff, after.staff);
  unsupportedDelete("staff users", sd.removed);
  const writeAccess = async (s: StaffUser) => {
    const id = uid("staff", s.id);
    await tx.delete(t.staffBuildingAccess).where(eq(t.staffBuildingAccess.staffId, id));
    if (s.buildings !== "all" && s.buildings.length) {
      await tx.insert(t.staffBuildingAccess).values(s.buildings.map((b) => ({ staffId: id, buildingId: buildingUid(b) })));
    }
  };
  for (const s of sd.added) {
    const i = after.staff.indexOf(s);
    await tx.insert(t.staffUsers).values({
      id: uid("staff", s.id),
      ref: s.id,
      name: s.name,
      email: s.email,
      initials: initialsOf(s.name),
      role: s.role,
      roleLabel: ROLE_LABEL[s.role],
      allBuildings: s.buildings === "all",
      active: s.active,
      position: i,
      invitedOn: dateOrNull(s.invitedIso),
      createdAt: seedAt(i, false),
    });
    await writeAccess(s);
  }
  for (const { before: p, after: s } of sd.changed) {
    await tx
      .update(t.staffUsers)
      .set({ name: s.name, email: s.email, role: s.role, allBuildings: s.buildings === "all", active: s.active, invitedOn: dateOrNull(s.invitedIso) })
      .where(eq(t.staffUsers.id, uid("staff", s.id)));
    if (JSON.stringify(p.buildings) !== JSON.stringify(s.buildings)) await writeAccess(s);
  }

  /* ---------- units, leases, residents ---------- */
  const ud = diff(before.units, after.units);
  unsupportedDelete("units", ud.removed);
  for (const u of ud.added) {
    await tx.insert(t.units).values({
      id: uid("unit", u.id),
      ref: u.id,
      buildingId: buildingUid(u.buildingId),
      label: u.label,
      floor: u.floor,
      status: u.status,
      currentLeaseId: u.leaseId ? uid("lease", u.leaseId) : null,
    });
  }
  for (const { after: u } of ud.changed) {
    await tx
      .update(t.units)
      .set({ label: u.label, floor: u.floor, status: u.status, currentLeaseId: u.leaseId ? uid("lease", u.leaseId) : null })
      .where(eq(t.units.id, uid("unit", u.id)));
  }

  const ld = diff(before.leases, after.leases);
  unsupportedDelete("leases", ld.removed);
  for (const l of ld.added) {
    await tx.insert(t.leases).values({
      id: uid("lease", l.id),
      ref: l.id,
      buildingId: buildingUid(l.buildingId),
      unitId: uid("unit", l.unitId),
      accountNumber: l.accountNumber,
      startDate: l.startIso,
      endDate: l.endIso,
      monthlyRentCents: l.rentCents,
      securityDepositCents: l.depositCents,
      autopay: l.autopay,
      bankLabel: l.bankLabel,
      status: l.status,
      createdAt: seedAt(after.leases.indexOf(l), false),
    });
  }
  for (const { after: l } of ld.changed) {
    await tx
      .update(t.leases)
      .set({
        accountNumber: l.accountNumber,
        startDate: l.startIso,
        endDate: l.endIso,
        monthlyRentCents: l.rentCents,
        securityDepositCents: l.depositCents,
        autopay: l.autopay,
        bankLabel: l.bankLabel,
        status: l.status,
      })
      .where(eq(t.leases.id, uid("lease", l.id)));
  }

  const rd = diff(before.residents, after.residents);
  unsupportedDelete("residents", rd.removed);
  const memberPosition = (r: AdminResident) => after.residents.filter((x) => x.leaseId === r.leaseId).indexOf(r);
  for (const r of rd.added) {
    await tx.insert(t.residents).values({
      id: uid("resident", r.id),
      ref: r.id,
      fullName: r.fullName,
      email: r.email,
      phone: r.phone,
      createdAt: seedAt(after.residents.indexOf(r), false),
    });
    await tx.insert(t.portalAccounts).values({
      id: uid("portal_account", r.id),
      residentId: uid("resident", r.id),
      status: r.portal,
      lastVisitOn: dateOrNull(r.lastVisitIso),
    });
  }
  // Memberships: drop every changed one first so the "one primary per lease" index never trips mid-way.
  const memberChanged = [
    ...rd.added,
    ...rd.changed.filter((c) => c.before.leaseId !== c.after.leaseId || c.before.isPrimary !== c.after.isPrimary).map((c) => c.after),
  ];
  if (memberChanged.length) {
    await tx.delete(t.leaseResidents).where(inArray(t.leaseResidents.residentId, memberChanged.map((r) => uid("resident", r.id))));
    for (const r of memberChanged) {
      await tx.insert(t.leaseResidents).values({
        leaseId: uid("lease", r.leaseId),
        residentId: uid("resident", r.id),
        role: r.isPrimary ? "primary" : "co_resident",
        position: memberPosition(r),
      });
    }
  }
  for (const { after: r } of rd.changed) {
    await tx.update(t.residents).set({ fullName: r.fullName, email: r.email, phone: r.phone }).where(eq(t.residents.id, uid("resident", r.id)));
    await tx
      .update(t.portalAccounts)
      .set({ status: r.portal, lastVisitOn: dateOrNull(r.lastVisitIso) })
      .where(eq(t.portalAccounts.residentId, uid("resident", r.id)));
  }

  /* ---------- rent ---------- */
  const cd = diff(before.rent, after.rent);
  unsupportedDelete("rent charges", cd.removed);
  const writeRentPayments = async (c: RentCharge) => {
    const chargeId = uid("rent_charge", c.id);
    await tx.delete(t.rentPayments).where(eq(t.rentPayments.chargeId, chargeId));
    if (c.payments.length) {
      await tx.insert(t.rentPayments).values(
        c.payments.map((p, i) => ({
          id: uid("rent_payment", p.id),
          ref: p.id,
          chargeId,
          amountCents: p.amountCents,
          paidOn: p.dateIso,
          method: rentMethodFromLabel(p.method),
          position: i,
        }))
      );
    }
  };
  const chargeCols = (c: RentCharge) => ({
    period: c.period,
    rentCents: c.rentCents,
    lateFeeCents: c.lateFeeCents,
    lateFeeWaived: c.waivedReason !== null,
    waivedReason: c.waivedReason,
  });
  for (const c of cd.added) {
    await tx.insert(t.rentCharges).values({ id: uid("rent_charge", c.id), ref: c.id, leaseId: uid("lease", c.leaseId), ...chargeCols(c) });
    await writeRentPayments(c);
  }
  for (const { before: p, after: c } of cd.changed) {
    await tx.update(t.rentCharges).set(chargeCols(c)).where(eq(t.rentCharges.id, uid("rent_charge", c.id)));
    if (JSON.stringify(p.payments) !== JSON.stringify(c.payments)) await writeRentPayments(c);
  }

  /* ---------- spaces ---------- */
  const spd = diff(before.spaces, after.spaces);
  unsupportedDelete("spaces", spd.removed);
  const priceUid = (spaceRef: string, version: number) => uid("space_price", `${spaceRef}:${version}`);
  const agreementUid = (spaceRef: string, version: string) => uid("space_agreement", `${spaceRef}:${version}`);
  const writeSpaceChildren = async (s: AdminSpace, prev: AdminSpace | null) => {
    const spaceId = uid("space", s.id);
    if (!prev || JSON.stringify(prev.pricing) !== JSON.stringify(s.pricing)) {
      for (const p of s.pricing) {
        const cols = {
          effectiveOn: p.effectiveIso,
          hourlyRateCents: p.hourlyRateCents,
          minHours: p.minHours,
          cleaningFeeCents: p.cleaningFeeCents,
          maxGuests: p.maxGuests,
          overtimeMinutes: p.overtimeMinutes,
          overtimeCents: p.overtimeCents,
          lateCancellationFeeCents: p.lateCancellationFeeCents,
          freeCancellationDays: p.freeCancellationDays,
        };
        // Price versions are never deleted: bookings keep pointing at the one they were quoted with.
        await tx
          .insert(t.spacePriceVersions)
          .values({ id: priceUid(s.id, p.version), spaceId, version: p.version, ...cols })
          .onConflictDoUpdate({ target: t.spacePriceVersions.id, set: cols });
      }
    }
    if (!prev || JSON.stringify(prev.agreements) !== JSON.stringify(s.agreements)) {
      for (const a of s.agreements) {
        const cols = { status: a.status, createdOn: a.createdIso, fileName: a.fileName };
        await tx
          .insert(t.spaceAgreements)
          .values({ id: agreementUid(s.id, a.version), spaceId, version: a.version, ...cols })
          .onConflictDoUpdate({ target: t.spaceAgreements.id, set: cols });
      }
      const keep = s.agreements.map((a) => agreementUid(s.id, a.version));
      await tx
        .delete(t.spaceAgreements)
        .where(keep.length ? and(eq(t.spaceAgreements.spaceId, spaceId), notInArray(t.spaceAgreements.id, keep)) : eq(t.spaceAgreements.spaceId, spaceId));
    }
    if (!prev || JSON.stringify(prev.blocked) !== JSON.stringify(s.blocked)) {
      await tx.delete(t.spaceBlockedDates).where(eq(t.spaceBlockedDates.spaceId, spaceId));
      if (s.blocked.length) {
        await tx.insert(t.spaceBlockedDates).values(s.blocked.map((b) => ({ spaceId, blockedOn: b.dateIso, reason: b.reason })));
      }
    }
  };
  for (const s of spd.added) {
    await tx.insert(t.spaces).values({
      id: uid("space", s.id),
      ref: s.id,
      buildingId: buildingUid(s.buildingId),
      category: s.category,
      name: s.name,
      openHour: s.openHour,
      closeHour: s.closeHour,
      active: s.active,
      position: after.spaces.indexOf(s),
    });
    await writeSpaceChildren(s, null);
  }
  for (const { before: p, after: s } of spd.changed) {
    await tx
      .update(t.spaces)
      .set({ category: s.category, name: s.name, openHour: s.openHour, closeHour: s.closeHour, active: s.active })
      .where(eq(t.spaces.id, uid("space", s.id)));
    await writeSpaceChildren(s, p);
  }
  const knownPrice = new Set(after.spaces.flatMap((s) => s.pricing.map((p) => `${s.id}:${p.version}`)));
  const knownAgreement = new Set(after.spaces.flatMap((s) => s.agreements.map((a) => `${s.id}:${a.version}`)));

  /* ---------- key requests ---------- */
  const kd = diff(before.keys, after.keys);
  unsupportedDelete("key requests", kd.removed);
  const writeKeyNotes = async (k: AdminKeyRequest) => {
    const id = uid("key_request", k.id);
    await tx.delete(t.keyRequestNotes).where(eq(t.keyRequestNotes.keyRequestId, id));
    if (k.notes.length) await tx.insert(t.keyRequestNotes).values(k.notes.map((body, position) => ({ keyRequestId: id, position, body })));
  };
  for (const k of kd.added) {
    await tx.insert(t.keyRequests).values({
      id: uid("key_request", k.id),
      ref: k.id,
      residentId: uid("resident", k.residentId),
      buildingId: buildingUid(k.buildingId),
      keyType: keyTypeFromLabel(k.keyType),
      quantity: k.quantity,
      unitPriceCents: k.unitPriceCents,
      totalCents: k.totalCents,
      status: k.status,
      paidAt: stamp(k.paidIso),
      pickedUpBy: k.pickedUpBy,
      createdAt: nyLocalToDate(k.requestedIso),
    });
    await writeKeyNotes(k);
  }
  for (const { before: p, after: k } of kd.changed) {
    await tx
      .update(t.keyRequests)
      .set({
        quantity: k.quantity,
        unitPriceCents: k.unitPriceCents,
        totalCents: k.totalCents,
        status: k.status,
        paidAt: keepStamp(t.keyRequests.paidAt, k.paidIso),
        pickedUpBy: k.pickedUpBy,
      })
      .where(eq(t.keyRequests.id, uid("key_request", k.id)));
    if (JSON.stringify(p.notes) !== JSON.stringify(k.notes)) await writeKeyNotes(k);
  }

  /* ---------- bookings ---------- */
  const bkd = diff(before.bookings, after.bookings);
  unsupportedDelete("bookings", bkd.removed);
  const bookingCols = (b: AdminBooking) => ({
    eventDate: b.dateIso,
    startHour: b.startHour,
    durationHours: b.durationHours,
    guests: b.guests,
    status: b.status,
    priceVersionId: b.quote && knownPrice.has(`${b.spaceId}:${b.quote.pricingVersion}`) ? priceUid(b.spaceId, b.quote.pricingVersion) : null,
    pricingVersion: b.quote?.pricingVersion ?? null,
    hourlyRateCents: b.quote?.hourlyRateCents ?? null,
    quotedHours: b.quote?.hours ?? null,
    rentalCents: b.quote?.rentalCents ?? null,
    cleaningCents: b.quote?.cleaningCents ?? null,
    totalCents: b.quote?.totalCents ?? null,
    lateCancellationFeeCents: b.quote?.lateCancellationFeeCents ?? null,
    freeCancellationDays: b.quote?.freeCancellationDays ?? null,
    agreementId: b.agreement && knownAgreement.has(`${b.spaceId}:${b.agreement.version}`) ? agreementUid(b.spaceId, b.agreement.version) : null,
    agreementVersion: b.agreement?.version ?? null,
    declineReason: b.declineReason,
  });
  const writeBookingChildren = async (b: AdminBooking, prev: AdminBooking | null) => {
    const id = uid("booking", b.id);
    if (!prev || JSON.stringify(prev.checklist) !== JSON.stringify(b.checklist)) {
      await tx.delete(t.bookingChecklistItems).where(eq(t.bookingChecklistItems.bookingId, id));
      const items = Object.entries(b.checklist);
      if (items.length) await tx.insert(t.bookingChecklistItems).values(items.map(([item, done]) => ({ bookingId: id, item, done })));
    }
    if (!prev || JSON.stringify(prev.notes) !== JSON.stringify(b.notes)) {
      await tx.delete(t.bookingNotes).where(eq(t.bookingNotes.bookingId, id));
      if (b.notes.length) await tx.insert(t.bookingNotes).values(b.notes.map((body, position) => ({ bookingId: id, position, body })));
    }
  };
  for (const b of bkd.added) {
    await tx.insert(t.bookings).values({
      id: uid("booking", b.id),
      ref: b.id,
      residentId: uid("resident", b.residentId),
      buildingId: buildingUid(b.buildingId),
      spaceId: uid("space", b.spaceId),
      ...bookingCols(b),
      agreementAcceptedAt: b.agreement ? nyLocalToDate(b.agreement.acceptedIso) : null,
      approvalDeadline: stamp(b.approvalDeadline),
      createdAt: parseStamp(b.createdIso),
    });
    await writeBookingChildren(b, null);
  }
  for (const { before: p, after: b } of bkd.changed) {
    await tx
      .update(t.bookings)
      .set({
        ...bookingCols(b),
        agreementAcceptedAt: b.agreement ? keepStamp(t.bookings.agreementAcceptedAt, b.agreement.acceptedIso) : null,
        approvalDeadline: keepStamp(t.bookings.approvalDeadline, b.approvalDeadline),
      })
      .where(eq(t.bookings.id, uid("booking", b.id)));
    await writeBookingChildren(b, p);
  }

  /* ---------- card payments ---------- */
  const pd = diff(before.payments, after.payments);
  unsupportedDelete("payments", pd.removed);
  const unitLabelOf = (residentRef: string): string => {
    const r = after.residents.find((x) => x.id === residentRef);
    const l = r && after.leases.find((x) => x.id === r.leaseId);
    const u = l && after.units.find((x) => x.id === l.unitId);
    return u?.label ?? "—";
  };
  const writeEvents = async (p: AdminPayment, from: number) => {
    const rows = p.events.slice(from).map((e, i) => ({
      paymentId: uid("payment", p.id),
      position: from + i,
      occurredAt: parseStamp(e.atIso),
      type: "admin",
      label: e.label,
      ref: e.ref,
    }));
    if (rows.length) await tx.insert(t.paymentEvents).values(rows);
  };
  for (const p of pd.added) {
    const card = parseCardLabel(p.cardLabel);
    const now = parseStamp(p.createdIso);
    await tx.insert(t.payments).values({
      id: uid("payment", p.id),
      ref: p.id,
      purpose: p.purpose,
      keyRequestId: p.purpose === "extra_key" ? uid("key_request", p.requestId) : null,
      bookingId: p.purpose === "space_booking" ? uid("booking", p.requestId) : null,
      residentId: uid("resident", p.residentId),
      buildingId: buildingUid(p.buildingId),
      unitLabel: unitLabelOf(p.residentId),
      amountCents: p.amountCents,
      refundedCents: p.refundedCents,
      status: p.status,
      lineItems: p.lineItems.map((li) => {
        // A key line is "unit price × quantity"; anything else is a single line.
        const k = p.purpose === "extra_key" ? after.keys.find((x) => x.id === p.requestId) : undefined;
        return k && li.amountCents === k.totalCents && k.quantity > 1
          ? { label: li.label, unitAmountCents: k.unitPriceCents, quantity: k.quantity }
          : { label: li.label, unitAmountCents: li.amountCents, quantity: 1 };
      }),
      approvalDeadline: stamp(p.approvalDeadline),
      cardBrand: card.brand,
      cardLast4: card.last4,
      needsReview: p.needsReview,
      createdAt: now,
      updatedAt: now,
    });
    await writeEvents(p, 0);
  }
  for (const { before: prev, after: p } of pd.changed) {
    const expected = meta.paymentVersions.get(p.id);
    const card = parseCardLabel(p.cardLabel);
    const res = await tx
      .update(t.payments)
      .set({
        status: p.status,
        refundedCents: p.refundedCents,
        needsReview: p.needsReview,
        approvalDeadline: keepStamp(t.payments.approvalDeadline, p.approvalDeadline),
        cardBrand: card.brand,
        cardLast4: card.last4,
        version: sql`${sql.identifier("version")} + 1`,
        updatedAt: new Date(),
      })
      .where(expected === undefined ? eq(t.payments.id, uid("payment", p.id)) : and(eq(t.payments.id, uid("payment", p.id)), eq(t.payments.version, expected)))
      .returning({ id: t.payments.id });
    if (res.length !== 1) throw new ConflictError(`Payment ${p.id}`);
    // Timeline is append-only: only the new tail is written.
    const keepsHistory = JSON.stringify(prev.events) === JSON.stringify(p.events.slice(0, prev.events.length));
    if (!keepsHistory) throw new Error(`Payment ${p.id}: events are append-only`);
    await writeEvents(p, prev.events.length);
    const refunded = p.refundedCents - prev.refundedCents;
    if (refunded > 0) {
      const reason = opts.refundReason?.trim() || p.events.at(-1)?.label || "Refund";
      await tx.insert(t.paymentRefunds).values({ paymentId: uid("payment", p.id), amountCents: refunded, reason, actor: opts.actor });
    }
  }

  /* ---------- renewals ---------- */
  const rnd = diff(before.renewals, after.renewals);
  unsupportedDelete("renewals", rnd.removed);
  for (const r of rnd.added) await writeRenewal(tx, r, null);
  for (const { before: p, after: r } of rnd.changed) await writeRenewal(tx, r, p);

  /* ---------- documents ---------- */
  const dd = diff(before.documents, after.documents);
  const docCols = (d: AdminDocument) => ({
    scope: d.group === "lease" ? ("lease" as const) : ("building" as const),
    allBuildings: d.group !== "lease" && d.buildings === "all",
    leaseId: d.group === "lease" && d.leaseId ? uid("lease", d.leaseId) : null,
    title: d.title,
    meta: d.meta,
    updatedOn: d.updatedIso,
    version: d.version,
    flag: d.flag,
    visible: d.visible,
    downloads: d.downloads,
    lead: d.lead,
    auto: d.auto,
    source: d.source,
    fileName: d.fileName,
    bytes: d.sizeBytes,
  });
  const writeDocBuildings = async (d: AdminDocument) => {
    const id = uid("document", d.id);
    await tx.delete(t.documentBuildings).where(eq(t.documentBuildings.documentId, id));
    if (d.group !== "lease" && Array.isArray(d.buildings) && d.buildings.length) {
      await tx.insert(t.documentBuildings).values(d.buildings.map((b) => ({ documentId: id, buildingId: buildingUid(b) })));
    }
  };
  if (dd.removed.length) await tx.delete(t.documents).where(inArray(t.documents.id, dd.removed.map((d) => uid("document", d.id))));
  for (const d of dd.added) {
    await tx.insert(t.documents).values({ id: uid("document", d.id), ref: d.id, ...docCols(d), createdAt: seedAt(after.documents.indexOf(d), true) });
    await writeDocBuildings(d);
  }
  for (const { before: p, after: d } of dd.changed) {
    await tx.update(t.documents).set(docCols(d)).where(eq(t.documents.id, uid("document", d.id)));
    if (JSON.stringify(p.buildings) !== JSON.stringify(d.buildings)) await writeDocBuildings(d);
  }

  /* ---------- announcements ---------- */
  const ad = diff(before.announcements, after.announcements);
  unsupportedDelete("announcements", ad.removed);
  const isFeaturedLive = (a: AdminAnnouncement) => a.featured && a.status === "published";
  const annCols = (a: AdminAnnouncement) => ({
    category: a.category,
    icon: a.icon,
    title: a.title,
    description: a.description,
    dateLabel: a.dateLabel,
    featured: a.featured,
    featuredAmount: a.featuredAmount,
    status: a.status,
    publishOn: a.publishIso,
    expireOn: a.expireIso,
    sendEmail: a.sendEmail,
    readPct: a.readPct,
    allBuildings: a.audience.buildings === "all",
    floorMin: a.audience.floors?.[0] ?? null,
    floorMax: a.audience.floors?.[1] ?? null,
  });
  const writeAudience = async (a: AdminAnnouncement) => {
    const id = uid("announcement", a.id);
    await tx.delete(t.announcementAudiences).where(eq(t.announcementAudiences.announcementId, id));
    if (a.audience.buildings !== "all" && a.audience.buildings.length) {
      await tx.insert(t.announcementAudiences).values(a.audience.buildings.map((b) => ({ announcementId: id, buildingId: buildingUid(b) })));
    }
  };
  // Un-feature first so the "one featured published" index never sees two at once.
  const annChanged = [...ad.changed].sort((x, y) => Number(isFeaturedLive(x.after)) - Number(isFeaturedLive(y.after)));
  for (const { before: p, after: a } of annChanged) {
    await tx.update(t.announcements).set(annCols(a)).where(eq(t.announcements.id, uid("announcement", a.id)));
    if (JSON.stringify(p.audience.buildings) !== JSON.stringify(a.audience.buildings)) await writeAudience(a);
  }
  for (const a of ad.added) {
    await tx.insert(t.announcements).values({ id: uid("announcement", a.id), ref: a.id, ...annCols(a), createdAt: seedAt(after.announcements.indexOf(a), true) });
    await writeAudience(a);
  }

  /* ---------- feedback ---------- */
  const fd = diff(before.feedback, after.feedback);
  unsupportedDelete("feedback", fd.removed);
  const writeReplies = async (f: AdminFeedback, from: number) => {
    const rows = f.replies.slice(from).map((r, i) => ({
      feedbackId: uid("feedback", f.id),
      position: from + i,
      repliedAt: parseStamp(r.atIso),
      repliedBy: r.by,
      body: r.text,
    }));
    if (rows.length) await tx.insert(t.feedbackReplies).values(rows);
  };
  for (const f of fd.added) {
    const anonymous = f.sender.kind === "anonymous";
    await tx.insert(t.feedback).values({
      id: uid("feedback", f.id),
      ref: f.id,
      buildingId: buildingUid(f.buildingId),
      residentId: f.sender.kind === "resident" ? uid("resident", f.sender.residentId) : null,
      anonymous,
      rating: f.rating,
      topic: f.topic,
      message: f.message,
      status: f.status,
      createdAt: parseStamp(f.createdIso),
    });
    await writeReplies(f, 0);
  }
  for (const { before: p, after: f } of fd.changed) {
    if (JSON.stringify(p.sender) !== JSON.stringify(f.sender)) throw new Error(`Feedback ${f.id}: sender is immutable`);
    await tx.update(t.feedback).set({ status: f.status, topic: f.topic, rating: f.rating, message: f.message }).where(eq(t.feedback.id, uid("feedback", f.id)));
    await writeReplies(f, p.replies.length);
  }

  /* ---------- outbox, audit, templates ---------- */
  const od = diff(before.outbox, after.outbox);
  unsupportedDelete("outbox messages", od.removed);
  for (const m of od.added) {
    await tx.insert(t.outbox).values({
      id: uid("outbox", m.id),
      ref: m.id,
      toAddress: m.to,
      subject: m.subject,
      body: m.body,
      source: m.source,
      status: m.status,
      attempts: m.attempts,
      createdAt: parseStamp(m.createdIso),
    });
  }
  for (const { after: m } of od.changed) {
    await tx.update(t.outbox).set({ status: m.status, attempts: m.attempts }).where(eq(t.outbox.id, uid("outbox", m.id)));
  }

  const aud = diff(before.audit, after.audit);
  if (aud.removed.length || aud.changed.length) throw new Error("The audit log is insert-only");
  if (aud.added.length) {
    await tx.insert(t.auditLog).values(
      aud.added.map((a) => ({
        id: uid("audit", a.id),
        ref: a.id,
        at: parseStamp(a.atIso),
        actor: a.actor,
        entity: a.entity,
        targetRef: a.refId,
        action: a.action,
        change: a.change,
        buildingId: buildingOrNull(a.buildingId),
      }))
    );
  }

  const td = diff(before.templates, after.templates);
  unsupportedDelete("templates", td.removed);
  for (const x of td.added) {
    await tx.insert(t.emailTemplates).values({ id: x.id, name: x.name, subject: x.subject, body: x.body, position: after.templates.indexOf(x) });
  }
  for (const { after: x } of td.changed) {
    await tx.update(t.emailTemplates).set({ name: x.name, subject: x.subject, body: x.body }).where(eq(t.emailTemplates.id, x.id));
  }

  /* ---------- settings & sequence ---------- */
  if (JSON.stringify(before.policies) !== JSON.stringify(after.policies)) await putSetting(tx, "policies", { ...after.policies });
  if (before.todayIso !== after.todayIso) {
    if (before.todayIso && after.todayIso < before.todayIso) throw new Error("The demo clock only moves forward");
    await putSetting(tx, "demo_clock", { todayIso: after.todayIso });
  }
  if (after.seq > before.seq) {
    // Never move the shared sequence backwards (portal writes use it too).
    await tx.execute(sql`select setval('app.ref_seq', greatest(${after.seq}::bigint, (select last_value from app.ref_seq)), true)`);
  }
}

async function putSetting(tx: Tx, key: string, value: Record<string, unknown>) {
  await tx
    .insert(t.settings)
    .values({ key, value, updatedAt: new Date() })
    .onConflictDoUpdate({ target: t.settings.key, set: { value, updatedAt: new Date() } });
}

const ROLE_LABEL: Record<StaffUser["role"], string> = {
  admin: "Admin · all buildings",
  manager: "Manager",
  staff: "Staff",
  readonly: "Read only",
};

/* ---------------- renewal aggregate ---------------- */

const signingUid = (renewalRef: string, method: string | null) => uid("renewal", `${renewalRef}#signing#${method ?? "none"}`);

/**
 * Writes one renewal (offer row, options, current signing with signers / visit / uploads,
 * questions). Also used by the portal repository after a resident action.
 */
export async function writeRenewal(tx: Tx, r: AdminRenewal, prev: AdminRenewal | null): Promise<void> {
  const o = r.offer;
  const offerId = uid("renewal", r.id);
  const cols = {
    offerKey: o.id,
    leaseId: uid("lease", r.leaseId),
    residentId: uid("resident", r.residentId),
    hasOffer: r.hasOffer,
    stage: o.stage,
    currentRentCents: o.currentRentCents,
    currentEndDate: o.currentEndIso,
    respondBy: o.respondByIso || null,
    signBy: o.signByIso || null,
    estOfferLabel: o.estOfferLabel,
    managerName: o.manager.name,
    managerInitials: o.manager.initials,
    managerRole: o.manager.role,
    managerPhone: o.manager.phone,
    managerEmail: o.manager.email,
    selectedTermMonths: o.selectedTermMonths,
    acceptedTermMonths: o.acceptedTermMonths,
    acceptedRentCents: o.acceptedRentCents,
    method: o.method,
    declineReason: o.declineReason,
    createdBy: r.createdBy,
  };
  if (!prev) {
    await tx.insert(t.renewalOffers).values({
      id: offerId,
      ref: r.id,
      ...cols,
      viewedAt: stamp(o.viewedAtIso),
      createdAt: stamp(r.createdIso),
      updatedAt: parseStamp(o.updatedAtIso),
    });
  } else {
    await tx
      .update(t.renewalOffers)
      .set({
        ...cols,
        viewedAt: keepStamp(t.renewalOffers.viewedAt, o.viewedAtIso),
        createdAt: keepStamp(t.renewalOffers.createdAt, r.createdIso),
        updatedAt: keepStamp(t.renewalOffers.updatedAt, o.updatedAtIso) ?? new Date(),
      })
      .where(eq(t.renewalOffers.id, offerId));
  }

  if (!prev || JSON.stringify(prev.offer.options) !== JSON.stringify(o.options)) {
    await tx.delete(t.renewalOfferOptions).where(eq(t.renewalOfferOptions.offerId, offerId));
    if (o.options.length) {
      await tx.insert(t.renewalOfferOptions).values(
        o.options.map((x) => ({
          offerId,
          termMonths: x.termMonths,
          monthlyRentCents: x.monthlyRentCents,
          startDate: x.startIso,
          endDate: x.endIso,
          startLabel: x.startLabel,
          endLabel: x.endLabel,
          fixedUntilLabel: x.fixedUntilLabel,
        }))
      );
    }
  }

  const signingChanged =
    !prev ||
    prev.offer.method !== o.method ||
    JSON.stringify(prev.offer.signing) !== JSON.stringify(o.signing);
  if (signingChanged) {
    const signingId = signingUid(r.id, o.method);
    // Only one signing track is current per offer.
    await tx.update(t.renewalSignings).set({ isCurrent: false }).where(and(eq(t.renewalSignings.offerId, offerId), sql`${sql.identifier("id")} <> ${signingId}`));
    const signingCols = { method: o.method, isCurrent: true, changeReasons: o.signing.changeReasons, changeComment: o.signing.changeComment };
    await tx
      .insert(t.renewalSignings)
      .values({ id: signingId, offerId, ...signingCols })
      .onConflictDoUpdate({ target: t.renewalSignings.id, set: signingCols });

    await tx.delete(t.renewalSigners).where(eq(t.renewalSigners.signingId, signingId));
    if (o.signing.signers.length) {
      await tx.insert(t.renewalSigners).values(
        o.signing.signers.map((s, position) => ({
          signingId,
          residentId: uid("resident", s.residentId),
          name: s.name,
          initials: s.initials,
          email: s.email,
          signed: s.signed,
          reminderSent: s.reminderSent,
          position,
        }))
      );
    }

    await tx.delete(t.renewalVisits).where(eq(t.renewalVisits.signingId, signingId));
    const v = o.signing.visit;
    if (v) {
      await tx.insert(t.renewalVisits).values({
        signingId,
        visitDate: v.dateIso,
        windowStart: v.windowStart,
        windowLabel: v.windowLabel,
        phone: v.phone,
        language: v.language,
        attendeeRefs: v.attendeeIds,
        notes: v.notes,
      });
    }

    const keepVersions = o.signing.uploads.map((u) => u.version);
    await tx
      .delete(t.renewalUploads)
      .where(
        keepVersions.length
          ? and(eq(t.renewalUploads.signingId, signingId), notInArray(t.renewalUploads.version, keepVersions))
          : eq(t.renewalUploads.signingId, signingId)
      );
    for (const u of o.signing.uploads) {
      const uploadId = uid("renewal", `${r.id}#upload#${o.method ?? "none"}#${u.version}`);
      await tx
        .insert(t.renewalUploads)
        .values({ id: uploadId, signingId, version: u.version, submittedAt: parseStamp(u.submittedAtIso) })
        .onConflictDoNothing({ target: t.renewalUploads.id });
      for (const [position, f] of u.files.entries()) {
        // storage_key is set by the upload flow and left untouched here.
        await tx
          .insert(t.renewalUploadFiles)
          .values({ id: f.id, uploadId, position, name: f.name, mime: f.mimeType, bytes: f.sizeBytes })
          .onConflictDoUpdate({ target: t.renewalUploadFiles.id, set: { uploadId, position, name: f.name, mime: f.mimeType, bytes: f.sizeBytes } });
      }
    }
  }

  const qd = diff(prev?.questions ?? [], r.questions);
  for (const q of qd.added) {
    await tx.insert(t.renewalQuestions).values({
      id: uid("renewal_question", `${r.id}:${q.id}`),
      ref: q.id,
      offerId,
      fromName: q.fromName,
      askedAt: parseStamp(q.atIso),
      body: q.text,
      replyAt: stamp(q.reply?.atIso),
      replyBy: q.reply?.by ?? null,
      replyBody: q.reply?.text ?? null,
    });
  }
  for (const { after: q } of qd.changed) {
    await tx
      .update(t.renewalQuestions)
      .set({ replyAt: stamp(q.reply?.atIso), replyBy: q.reply?.by ?? null, replyBody: q.reply?.text ?? null, body: q.text })
      .where(eq(t.renewalQuestions.id, uid("renewal_question", `${r.id}:${q.id}`)));
  }
}
