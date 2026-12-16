import "server-only";

// PortalRepository on the database: key requests and bookings live in the same tables
// the staff panel uses. Display strings are derived on read (see describe.ts).

import { and, asc, desc, eq, inArray, or, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { uid } from "@/lib/db/ids";
import { insertAudit } from "@/lib/db/audit";
import { KEY_TYPE_LABEL, type KeyTypeId } from "@/lib/db/mappers/labels";
import * as t from "@/lib/db/schema";
import { withWriteLock, type Tx } from "@/lib/db/tx";
import { dateToNyDate } from "@/lib/db/tz";
import { guideSpace, guideSpaces } from "@/lib/portal/guide-bookings";
import { describeBooking, describeKey } from "@/lib/portal/describe";
import type {
  BookingLifecycleStatus,
  KeyLifecycleStatus,
  PortalFeedbackRecord,
  PortalRepository,
  PortalRequestRecord,
  RequestAuditEntry,
} from "@/lib/portal/repository";

type KeyRow = typeof t.keyRequests.$inferSelect;
type BookingRow = typeof t.bookings.$inferSelect;
type PaymentLite = { ref: string; keyRequestId: string | null; bookingId: string | null; refundedCents: number; cardLast4: string | null; createdAt: Date };

async function slaDays(): Promise<number> {
  const [row] = await getDb().select({ value: t.settings.value }).from(t.settings).where(eq(t.settings.key, "policies"));
  const n = (row?.value as { keySlaBusinessDays?: unknown } | undefined)?.keySlaBusinessDays;
  return typeof n === "number" ? n : 2;
}

function latestPayment(list: PaymentLite[], ownerId: string, kind: "key" | "booking"): PaymentLite | undefined {
  return list
    .filter((p) => (kind === "key" ? p.keyRequestId : p.bookingId) === ownerId)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
}

async function paymentsFor(keyIds: string[], bookingIds: string[]): Promise<PaymentLite[]> {
  const conds = [];
  if (keyIds.length) conds.push(inArray(t.payments.keyRequestId, keyIds));
  if (bookingIds.length) conds.push(inArray(t.payments.bookingId, bookingIds));
  if (!conds.length) return [];
  return getDb()
    .select({
      ref: t.payments.ref,
      keyRequestId: t.payments.keyRequestId,
      bookingId: t.payments.bookingId,
      refundedCents: t.payments.refundedCents,
      cardLast4: t.payments.cardLast4,
      createdAt: t.payments.createdAt,
    })
    .from(t.payments)
    .where(conds.length === 1 ? conds[0] : or(...conds));
}

async function residentRefs(ids: string[]): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  const rows = await getDb().select({ id: t.residents.id, ref: t.residents.ref }).from(t.residents).where(inArray(t.residents.id, [...new Set(ids)]));
  return new Map(rows.map((r) => [r.id, r.ref]));
}

async function buildingRefs(ids: string[]): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  const rows = await getDb().select({ id: t.buildings.id, ref: t.buildings.ref }).from(t.buildings).where(inArray(t.buildings.id, [...new Set(ids)]));
  return new Map(rows.map((r) => [r.id, r.ref]));
}

async function mapKeys(rows: KeyRow[]): Promise<PortalRequestRecord[]> {
  if (!rows.length) return [];
  const [pays, res, blds, sla] = await Promise.all([
    paymentsFor(rows.map((r) => r.id), []),
    residentRefs(rows.map((r) => r.residentId)),
    buildingRefs(rows.map((r) => r.buildingId)),
    slaDays(),
  ]);
  return rows.map((k) => {
    const p = latestPayment(pays, k.id, "key");
    const d = describeKey({
      keyTypeId: k.keyType,
      quantity: k.quantity,
      status: k.status as KeyLifecycleStatus,
      totalCents: k.totalCents,
      createdDateIso: dateToNyDate(k.createdAt),
      paidDateIso: k.paidAt ? dateToNyDate(k.paidAt) : null,
      pickedUpBy: k.pickedUpBy,
      refundedCents: p?.refundedCents,
      cardLast4: p?.cardLast4,
      slaBusinessDays: sla,
    });
    return {
      id: k.ref,
      kind: "key" as const,
      residentId: res.get(k.residentId),
      buildingId: blds.get(k.buildingId),
      paymentId: p?.ref,
      ...d,
      lifecycleStatus: k.status as KeyLifecycleStatus,
      feeCents: k.totalCents,
      refundedCents: p?.refundedCents ?? 0,
      createdAtIso: k.createdAt.toISOString(),
      keyTypeId: k.keyType,
      quantity: k.quantity,
      ...(k.pickedUpBy ? { pickedUpBy: k.pickedUpBy } : {}),
    };
  });
}

async function mapBookings(rows: BookingRow[]): Promise<PortalRequestRecord[]> {
  if (!rows.length) return [];
  const [pays, res, blds, spaces] = await Promise.all([
    paymentsFor([], rows.map((r) => r.id)),
    residentRefs(rows.map((r) => r.residentId)),
    buildingRefs(rows.map((r) => r.buildingId)),
    getDb()
      .select({ id: t.spaces.id, ref: t.spaces.ref, name: t.spaces.name })
      .from(t.spaces)
      .where(inArray(t.spaces.id, [...new Set(rows.map((r) => r.spaceId))])),
  ]);
  const space = new Map(spaces.map((s) => [s.id, s]));
  return rows.map((b) => {
    const p = latestPayment(pays, b.id, "booking");
    const s = space.get(b.spaceId);
    const d = describeBooking({
      spaceName: s?.name ?? "Space",
      eventDateIso: b.eventDate,
      startHour: b.startHour,
      durationHours: b.durationHours,
      guests: b.guests,
      status: b.status as BookingLifecycleStatus,
      totalCents: b.totalCents,
      refundedCents: p?.refundedCents,
      createdDateIso: dateToNyDate(b.createdAt),
    });
    return {
      id: b.ref,
      kind: "booking" as const,
      residentId: res.get(b.residentId),
      buildingId: blds.get(b.buildingId),
      paymentId: p?.ref,
      ...d,
      lifecycleStatus: b.status as BookingLifecycleStatus,
      ...(b.totalCents !== null ? { feeCents: b.totalCents } : {}),
      refundedCents: p?.refundedCents ?? 0,
      createdAtIso: b.createdAt.toISOString(),
      ...(b.agreementVersion ? { agreementVersion: b.agreementVersion } : {}),
      ...(b.agreementAcceptedAt ? { agreementAcceptedAtIso: b.agreementAcceptedAt.toISOString() } : {}),
      spaceId: s?.ref,
      eventDateIso: b.eventDate,
      startHour: b.startHour,
      durationHours: b.durationHours,
      guests: b.guests,
      ...(b.approvalDeadline ? { approvalDeadlineIso: b.approvalDeadline.toISOString() } : {}),
      ...(b.declineReason ? { declineReason: b.declineReason } : {}),
      ...(b.pricingVersion !== null
        ? {
            quote: {
              pricingVersion: b.pricingVersion,
              hourlyRateCents: b.hourlyRateCents ?? 0,
              hours: b.quotedHours ?? b.durationHours,
              rentalCents: b.rentalCents ?? 0,
              cleaningCents: b.cleaningCents ?? 0,
              totalCents: b.totalCents ?? 0,
              lateCancellationFeeCents: b.lateCancellationFeeCents ?? 0,
              freeCancellationDays: b.freeCancellationDays ?? 0,
            },
          }
        : {}),
    };
  });
}

function sortNewest(list: PortalRequestRecord[]): PortalRequestRecord[] {
  return list.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
}

async function writeAudits(tx: Tx, record: PortalRequestRecord, entries: RequestAuditEntry[]) {
  for (const a of entries) {
    await insertAudit(tx, {
      actor: a.actor,
      entity: "request",
      targetRef: record.id,
      action: a.note ? `${a.type} · ${a.note}` : a.type,
      buildingRef: record.buildingId ?? null,
      at: new Date(a.at),
    });
  }
}

function keyTypeId(value: string | undefined): KeyTypeId {
  if (value && value in KEY_TYPE_LABEL) return value as KeyTypeId;
  throw new Error("Invalid key type");
}

const isKeyRef = (ref: string) => ref.startsWith("KR-");

export const dbPortalRepository: PortalRepository = {
  async listRequests(kind, residentId) {
    const db = getDb();
    const rid = residentId ? uid("resident", residentId) : undefined;
    const [keys, bookings] = await Promise.all([
      kind === "booking" ? Promise.resolve([]) : db.select().from(t.keyRequests).where(rid ? eq(t.keyRequests.residentId, rid) : undefined).orderBy(desc(t.keyRequests.createdAt)),
      kind === "key" ? Promise.resolve([]) : db.select().from(t.bookings).where(rid ? eq(t.bookings.residentId, rid) : undefined).orderBy(desc(t.bookings.createdAt)),
    ]);
    return sortNewest([...(await mapKeys(keys)), ...(await mapBookings(bookings))]);
  },

  async getRequest(id) {
    const db = getDb();
    if (isKeyRef(id)) {
      const rows = await db.select().from(t.keyRequests).where(eq(t.keyRequests.ref, id));
      return (await mapKeys(rows))[0] ?? null;
    }
    const rows = await db.select().from(t.bookings).where(eq(t.bookings.ref, id));
    return (await mapBookings(rows))[0] ?? null;
  },

  async addRequest(record) {
    if (!record.residentId || !record.buildingId) throw new Error("Request needs a resident and a building");
    await withWriteLock(async (tx) => {
      const createdAt = new Date(record.createdAtIso);
      if (record.kind === "key") {
        const qty = record.quantity ?? 1;
        const total = record.feeCents ?? 0;
        await tx.insert(t.keyRequests).values({
          id: uid("key_request", record.id),
          ref: record.id,
          residentId: uid("resident", record.residentId!),
          buildingId: uid("building", record.buildingId!),
          keyType: keyTypeId(record.keyTypeId),
          quantity: qty,
          unitPriceCents: Math.round(total / qty),
          totalCents: total,
          status: (record.lifecycleStatus ?? "pending_payment") as KeyLifecycleStatus,
          createdAt,
        });
      } else {
        const spaceRef = record.spaceId!;
        // Add the guide's room on first use in an existing database, in the booking transaction.
        const guide = guideSpace(record.buildingId!, spaceRef);
        if (guide) {
          await tx
            .insert(t.spaces)
            .values({
              id: uid("space", spaceRef),
              ref: spaceRef,
              buildingId: uid("building", record.buildingId!),
              name: guide.name,
              category: guide.category,
              icon: guide.icon,
              hoursLabel: guide.hoursLabel,
              openHour: guide.openHour,
              closeHour: guide.closeHour,
              position: 4 + guideSpaces.indexOf(guide),
            })
            .onConflictDoNothing();
        }
        const q = record.quote;
        const [agreement] = record.agreementVersion
          ? await tx
              .select({ id: t.spaceAgreements.id })
              .from(t.spaceAgreements)
              .where(
                and(
                  eq(t.spaceAgreements.spaceId, uid("space", spaceRef)),
                  eq(t.spaceAgreements.version, record.agreementVersion),
                ),
              )
          : [];
        const [price] = q
          ? await tx
              .select({ id: t.spacePriceVersions.id })
              .from(t.spacePriceVersions)
              .where(
                and(
                  eq(t.spacePriceVersions.spaceId, uid("space", spaceRef)),
                  eq(t.spacePriceVersions.version, q.pricingVersion),
                ),
              )
          : [];
        await tx.insert(t.bookings).values({
          id: uid("booking", record.id),
          ref: record.id,
          residentId: uid("resident", record.residentId!),
          buildingId: uid("building", record.buildingId!),
          spaceId: uid("space", spaceRef),
          eventDate: record.eventDateIso!,
          startHour: record.startHour!,
          durationHours: record.durationHours!,
          guests: record.guests ?? "",
          status: (record.lifecycleStatus ?? "requested") as BookingLifecycleStatus,
          priceVersionId: price?.id ?? null,
          pricingVersion: q?.pricingVersion ?? null,
          hourlyRateCents: q?.hourlyRateCents ?? null,
          quotedHours: q?.hours ?? null,
          rentalCents: q?.rentalCents ?? null,
          cleaningCents: q?.cleaningCents ?? null,
          totalCents: q?.totalCents ?? null,
          lateCancellationFeeCents: q?.lateCancellationFeeCents ?? null,
          freeCancellationDays: q?.freeCancellationDays ?? null,
          agreementId: agreement?.id ?? null,
          agreementVersion: record.agreementVersion ?? null,
          agreementAcceptedAt:
            record.agreementVersion && record.agreementAcceptedAtIso
              ? new Date(record.agreementAcceptedAtIso)
              : null,
          approvalDeadline: record.approvalDeadlineIso ? new Date(record.approvalDeadlineIso) : null,
          createdAt,
        });
      }
      await writeAudits(tx, record, record.audit ?? []);
    });
  },

  async updateRequest(id, updater) {
    const current = await this.getRequest(id);
    if (!current) return null;
    const next = updater({ ...current, audit: [] });
    await withWriteLock(async (tx) => {
      if (current.kind === "key") {
        const becamePaid = next.lifecycleStatus === "paid_pending_pickup" && current.lifecycleStatus !== "paid_pending_pickup";
        await tx
          .update(t.keyRequests)
          .set({
            status: next.lifecycleStatus as KeyLifecycleStatus,
            ...(becamePaid ? { paidAt: sql`coalesce(${sql.identifier("paid_at")}, now())` } : {}),
          })
          .where(eq(t.keyRequests.ref, id));
      } else {
        await tx
          .update(t.bookings)
          .set({
            status: next.lifecycleStatus as BookingLifecycleStatus,
            approvalDeadline: next.approvalDeadlineIso ? new Date(next.approvalDeadlineIso) : null,
            declineReason: next.declineReason ?? null,
          })
          .where(eq(t.bookings.ref, id));
      }
      await writeAudits(tx, current, next.audit ?? []);
    });
    return this.getRequest(id);
  },

  async addFeedback(record: PortalFeedbackRecord) {
    if (!record.buildingId) throw new Error("Feedback needs a building");
    await getDb().insert(t.feedback).values({
      id: uid("feedback", record.id),
      ref: record.id,
      buildingId: uid("building", record.buildingId),
      // Anonymous feedback keeps no link to the sender anywhere.
      residentId: record.anonymous || !record.residentId ? null : uid("resident", record.residentId),
      anonymous: record.anonymous || !record.residentId,
      rating: record.rating,
      topic: record.topic,
      message: record.message,
      status: "new",
      createdAt: new Date(record.createdAtIso),
    });
  },

  async reset() {
    throw new Error("Use Reset demo (db:reset) to restore the database.");
  },
};

/** Requests of one resident, oldest first (used by tests and the demo tools). */
export async function listResidentRequests(residentRef: string): Promise<PortalRequestRecord[]> {
  const db = getDb();
  const rid = uid("resident", residentRef);
  const [keys, bookings] = await Promise.all([
    db.select().from(t.keyRequests).where(eq(t.keyRequests.residentId, rid)).orderBy(asc(t.keyRequests.createdAt)),
    db.select().from(t.bookings).where(eq(t.bookings.residentId, rid)).orderBy(asc(t.bookings.createdAt)),
  ]);
  return [...(await mapKeys(keys)), ...(await mapBookings(bookings))];
}
