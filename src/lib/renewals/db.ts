import "server-only";

// Renewal offers, renewal files and notifications on the database and private Storage.
// Same tables and rows the staff panel reads, so a resident step shows up there at once.

import { eq } from "drizzle-orm";
import { buildRenewalOffer } from "@/lib/admin/adapters";
import { renewalForLease } from "@/lib/admin/selectors";
import type { AdminRenewal, AdminState } from "@/lib/admin/types";
import { insertAudit } from "@/lib/db/audit";
import { getDb } from "@/lib/db/client";
import { uid } from "@/lib/db/ids";
import { writeRenewal } from "@/lib/db/mappers/persist";
import { readWorld } from "@/lib/db/mappers/world";
import * as t from "@/lib/db/schema";
import { nextRefNumber, withWriteLock, type Tx } from "@/lib/db/tx";
import { EXT_FOR_MIME, getObjectStore } from "@/lib/storage";
import type { FileStorage, NotificationMessage, NotificationService, RenewalRepository } from "@/lib/renewals";
import type { AuditEvent, RenewalOffer } from "@/lib/renewals/types";

/** Storage key of a renewal file: never the resident's file name. */
export function renewalFileKey(renewalRef: string, version: number, fileId: string, mime: string): string {
  const ext = (EXT_FOR_MIME as Record<string, string>)[mime] ?? "bin";
  return `uploads/renewals/${renewalRef}/${version}/${fileId}.${ext}`;
}

/** Offer shown for a lease that has no renewal record yet ("not due"). */
function syntheticOffer(state: AdminState, leaseId: string): RenewalOffer {
  const lease = state.leases.find((l) => l.id === leaseId);
  if (!lease) throw new Error("Lease not found");
  const building = state.buildings.find((b) => b.id === lease.buildingId)!;
  const household = state.residents.filter((r) => r.leaseId === leaseId);
  const manager = building.managerName === "Unassigned" ? "Leasing team" : building.managerName;
  return buildRenewalOffer({
    ref: `pending-${leaseId}`,
    leaseId,
    unitLabel: lease.unitId.split(":")[1] ?? lease.unitId,
    buildingName: building.name,
    photoUrl: building.photo ?? "/images/portal/the-fleet-brooklyn.jpg",
    currentRentCents: lease.rentCents,
    currentEndIso: lease.endIso,
    respondByIso: "",
    signByIso: "",
    estOfferLabel: "",
    manager: { name: manager, initials: manager.slice(0, 1), role: "Leasing Manager", phone: building.teamPhone, email: building.teamEmail },
    residents: household.map((r) => ({ id: r.id, name: r.fullName, email: r.email })),
    signed: {},
    options: [],
    stage: "not_due",
    acceptedTermMonths: null,
    method: null,
    visit: null,
    uploads: [],
    declineReason: null,
    viewedAtIso: null,
    updatedAtIso: `${state.todayIso}T09:00`,
  });
}

async function save(tx: Tx, offer: RenewalOffer, audit: AuditEvent | null): Promise<void> {
  const { state } = await readWorld(tx);
  const prev = state.renewals.find((r) => r.id === offer.id || (r.leaseId === offer.leaseId && r.offer.id === offer.id));
  if (!prev) throw new Error("Renewal not found");
  const next: AdminRenewal = { ...prev, offer };
  await writeRenewal(tx, next, prev);

  // Give new renewal files their storage key (the signed upload put them there before this commit).
  for (const up of offer.signing.uploads) {
    for (const f of up.files) {
      if (!f.storageKey) continue;
      await tx
        .update(t.renewalUploadFiles)
        .set({ storageKey: f.storageKey ?? renewalFileKey(prev.id, up.version, f.id, f.mimeType) })
        .where(eq(t.renewalUploadFiles.id, f.id));
    }
  }

  if (audit) {
    const lease = state.leases.find((l) => l.id === offer.leaseId);
    await insertAudit(tx, {
      actor: audit.actor,
      entity: "renewal",
      targetRef: prev.id,
      action: audit.action,
      change: audit.fromStage !== audit.toStage ? `${audit.fromStage} → ${audit.toStage}` : (audit.detail ?? null),
      buildingRef: lease?.buildingId ?? null,
      at: new Date(audit.atIso),
    });
  }
}

/** A resident question about the renewal, shown to staff in the renewal detail. */
export async function addRenewalQuestion(leaseId: string, fromName: string, text: string, at: Date): Promise<void> {
  await withWriteLock(async (tx) => {
    const { state } = await readWorld(tx);
    const prev = renewalForLease(state, leaseId);
    if (!prev || !prev.hasOffer) throw new Error("Renewal not found");
    const q = { id: `Q-${await nextRefNumber(tx)}`, fromName, atIso: at.toISOString(), text, reply: null };
    await writeRenewal(tx, { ...prev, questions: [...prev.questions, q] }, prev);
  });
}

export const dbRenewalRepository: RenewalRepository = {
  async getOffer(leaseId) {
    const { state } = await readWorld(getDb());
    return renewalForLease(state, leaseId)?.offer ?? syntheticOffer(state, leaseId);
  },
  async saveOfferWithAudit(offer, audit) {
    await withWriteLock((tx) => save(tx, offer, audit));
  },
  async saveOfferDirect(offer) {
    await withWriteLock((tx) => save(tx, offer, null));
  },
  async getAuditLog(offerId) {
    const rows = await getDb().select().from(t.auditLog).where(eq(t.auditLog.targetRef, offerId));
    return rows.map((r) => ({
      id: r.ref,
      offerId,
      actor: r.actor,
      action: r.action,
      fromStage: "offer" as const,
      toStage: "offer" as const,
      atIso: r.at.toISOString(),
      ...(r.change ? { detail: r.change } : {}),
    }));
  },
  async reset() {
    throw new Error("Use Reset demo (db:reset) to restore the database.");
  },
};

/** Renewal files in the private bucket. `id` is the storage key. */
export const storageFileStorage: FileStorage = {
  async put(id, _name, mimeType, bytes) {
    await getObjectStore().put(id, bytes, mimeType);
  },
  async get(id) {
    const bytes = await getObjectStore().get(id);
    if (!bytes) return null;
    const ext = id.split(".").pop() ?? "";
    const mimeType = Object.entries(EXT_FOR_MIME).find(([, e]) => e === ext)?.[0] ?? "application/octet-stream";
    return { name: id.split("/").pop() ?? "file", mimeType, bytes };
  },
  async clear() {
    // Uploads are cleared by Reset demo only.
  },
};

/** Writes the e-mail to the Outbox with status not_sent. Nothing is delivered. */
export async function recordOutbox(
  tx: Tx,
  m: { to: string; subject: string; body: string; source: string; at?: Date }
): Promise<string> {
  const ref = `OB-${await nextRefNumber(tx)}`;
  await tx.insert(t.outbox).values({
    id: uid("outbox", ref),
    ref,
    toAddress: m.to,
    subject: m.subject.slice(0, 300),
    body: m.body.slice(0, 4000),
    source: m.source,
    status: m.to ? "not_sent" : "failed",
    attempts: 0,
    createdAt: m.at ?? new Date(),
  });
  return ref;
}

export const outboxNotificationService: NotificationService = {
  async send(to, subject, body) {
    await withWriteLock((tx) => recordOutbox(tx, { to, subject, body, source: "Resident portal" }));
  },
  async listOutbox(): Promise<readonly NotificationMessage[]> {
    const rows = await getDb().select().from(t.outbox);
    return rows.map((r) => ({ id: r.ref, to: r.toAddress, subject: r.subject, body: r.body, sentAtIso: r.createdAt.toISOString() }));
  },
};
