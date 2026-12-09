import "server-only";

// Unified demo seed: one set of fictitious records for the resident portal and the staff
// panel. Source: createAdminSeed() (admin-demo.ts wins where the old portal fixtures
// differed; see docs/database/demo-db.md). Sample PDFs go to the private bucket under
// seed/<type>/<id>.pdf. Idempotent: an already seeded database is left alone.

import { readFile } from "node:fs/promises";
import path from "node:path";
import { eq, inArray, sql } from "drizzle-orm";
import { createAdminSeed } from "@/lib/data/admin-demo";
import { DEMO_PROFILES } from "@/lib/admin/demo-profiles";
import { ADMIN_STATE_VERSION, type AdminState } from "@/lib/admin/types";
import type { Db } from "@/lib/db/client";
import { uid } from "@/lib/db/ids";
import { writeWorldDiff } from "@/lib/db/mappers/persist";
import * as t from "@/lib/db/schema";
import type { SpaceRule } from "@/lib/db/schema";
import { rowsOf } from "@/lib/db/tx";
import { isDemoMode } from "@/lib/env";
import type { ObjectStore } from "@/lib/storage";
import { demoPdf } from "@/lib/storage/demo-pdf";

/** First readable number handed out after the seed (seed refs stay below it). */
export const REF_SEQ_START = 10000;
const SEED_BASE = new Date("2026-12-01T12:00:00Z");

/** Residents with a "Demo residents" login button (two at The Fleet, one at 99 Fleet Place). */
export const DEMO_LOGIN_RESIDENTS = ["dr", "ar", "lw"] as const;

const LOUNGE_PDF_PUBLIC_PATH = "documents/the-fleet-resident-lounge-agreement.pdf";

/**
 * Lounge house rules. Placeholders are filled from the current price version so the
 * text never disagrees with the numbers: {overtimeCents} {overtimeMinutes} {lateFee}
 * {freeDays} {close}.
 */
const LOUNGE_RULES: SpaceRule[] = [
  { icon: "clipboard", title: "Guest list 48 hours ahead", description: "Guests check in with building staff and may be asked for ID." },
  { icon: "clock", title: "Overtime is billed", description: "{overtimeCents} per {overtimeMinutes} minutes. It never extends the {close} close." },
  { icon: "calendar", title: "Late cancellation: {lateFee}", description: "Cancel in writing {freeDays}+ days before the event to pay nothing." },
  { icon: "shield", title: "You host, you stay", description: "Be present throughout. You're responsible for guests and any damage." },
  { icon: "wall", title: "Nothing on the walls", description: "No tape, nails or hooks. Return furniture to its place." },
  { icon: "ban", title: "No pets, smoking or vaping", description: "Service animals and legally required accommodations excepted." },
  { icon: "wine", title: "Alcohol for 21+ only", description: "No sale of alcohol without the required legal authorizations." },
  { icon: "volume", title: "Music at a reasonable volume", description: "DJs allowed. Lower it right away if staff ask." },
  { icon: "lock", title: "Lounge access only", description: "No rooftop, other amenities or residential floors." },
];

/** Display details of the seeded spaces (icon, hours line). */
const SPACE_DISPLAY: { id: string; icon: string; hoursLabel: string }[] = [
  { id: "rooftop-terrace", icon: "roof", hoursLabel: "8 AM – 10 PM" },
  { id: "resident-lounge", icon: "lounge", hoursLabel: "Until 11 PM" },
  { id: "game-room", icon: "game", hoursLabel: "9 AM – 10 PM" },
  { id: "fitness-center", icon: "fitness", hoursLabel: "Open 24 hours" },
];

/** The admin seed, adjusted for the database (shared ref sequence, files in storage). */
export function buildSeedState(): AdminState {
  const s = createAdminSeed();
  s.seq = Math.max(s.seq, REF_SEQ_START);
  s.documents = s.documents.map((d) => ({ ...d, publicHref: null }));
  return s;
}

export function emptyState(): AdminState {
  const s = createAdminSeed();
  return {
    ...s,
    version: ADMIN_STATE_VERSION,
    todayIso: "",
    seq: 0,
    buildings: [],
    units: [],
    leases: [],
    residents: [],
    rent: [],
    payments: [],
    bookings: [],
    keys: [],
    renewals: [],
    documents: [],
    announcements: [],
    feedback: [],
    spaces: [],
    outbox: [],
    audit: [],
    staff: [],
    templates: [],
    policies: {} as AdminState["policies"],
  };
}

interface SeedFile {
  key: string;
  bytes: Uint8Array;
  mime: string;
}

async function loungeAgreementPdf(): Promise<Uint8Array> {
  try {
    return new Uint8Array(await readFile(path.join(process.cwd(), "public", LOUNGE_PDF_PUBLIC_PATH)));
  } catch {
    // Serverless functions may not ship /public: fetch the deployed static file instead.
    const base = process.env.APP_URL?.replace(/\/+$/, "");
    if (base) {
      const res = await fetch(`${base}/${LOUNGE_PDF_PUBLIC_PATH}`);
      if (res.ok) return new Uint8Array(await res.arrayBuffer());
    }
    return demoPdf("The Fleet Resident Lounge Agreement", ["Version v1", "Sample agreement for the demo."]);
  }
}

export const seedKey = {
  document: (ref: string) => `seed/documents/${ref}.pdf`,
  agreement: (spaceRef: string, version: string) => `seed/agreements/${spaceRef}-${version}.pdf`,
  renewalFile: (fileId: string) => `seed/renewals/${fileId}.pdf`,
};

async function seedFiles(state: AdminState): Promise<{ files: SeedFile[]; docKeys: Map<string, SeedFile>; agreementKeys: Map<string, SeedFile>; renewalKeys: Map<string, SeedFile> }> {
  const files: SeedFile[] = [];
  const docKeys = new Map<string, SeedFile>();
  const agreementKeys = new Map<string, SeedFile>();
  const renewalKeys = new Map<string, SeedFile>();
  const lounge = await loungeAgreementPdf();

  for (const s of state.spaces) {
    for (const a of s.agreements) {
      const f = { key: seedKey.agreement(s.id, a.version), bytes: lounge, mime: "application/pdf" };
      files.push(f);
      agreementKeys.set(`${s.id}:${a.version}`, f);
    }
  }
  for (const d of state.documents) {
    const f =
      d.source === "public"
        ? { key: seedKey.document(d.id), bytes: lounge, mime: "application/pdf" }
        : { key: seedKey.document(d.id), bytes: demoPdf(d.title, [d.meta, `Reference ${d.id} · updated ${d.updatedIso}`]), mime: "application/pdf" };
    files.push(f);
    docKeys.set(d.id, f);
  }
  for (const r of state.renewals) {
    for (const u of r.offer.signing.uploads) {
      for (const file of u.files) {
        const f = {
          key: seedKey.renewalFile(file.id),
          bytes: demoPdf("Signed lease renewal (sample upload)", [`${r.offer.unit} · ${r.offer.building}`, `Renewal ${r.id} · version ${u.version}`]),
          mime: "application/pdf",
        };
        files.push(f);
        renewalKeys.set(file.id, f);
      }
    }
  }
  return { files, docKeys, agreementKeys, renewalKeys };
}

export async function isSeeded(db: Db): Promise<boolean> {
  const rows = await db.select({ key: t.settings.key }).from(t.settings).where(eq(t.settings.key, "demo_clock"));
  return rows.length > 0;
}

export async function seedDatabase(db: Db, store: ObjectStore, log: (msg: string) => void = () => {}): Promise<"seeded" | "skipped"> {
  if (await isSeeded(db)) {
    log("Database already seeded: nothing to do (use db:reset to start over).");
    return "skipped";
  }
  const state = buildSeedState();
  const { files, docKeys, agreementKeys, renewalKeys } = await seedFiles(state);

  // Files first: the database never points at an object that is not there.
  for (const f of files) await store.put(f.key, f.bytes, f.mime);
  log(`Uploaded ${files.length} sample files.`);

  await db.transaction(async (tx) => {
    await writeWorldDiff(tx, emptyState(), state, { paymentVersions: new Map() }, { actor: "system", seedBase: SEED_BASE });

    // Columns the admin state does not carry.
    for (const [i, p] of DEMO_PROFILES.entries()) {
      await tx
        .update(t.staffUsers)
        .set({ demoProfile: true, initials: p.initials, roleLabel: p.roleLabel })
        .where(eq(t.staffUsers.id, uid("staff", `SU-${i + 1}`)));
    }
    await tx
      .update(t.portalAccounts)
      .set({ demoLogin: true })
      .where(inArray(t.portalAccounts.residentId, DEMO_LOGIN_RESIDENTS.map((r) => uid("resident", r))));

    for (const item of SPACE_DISPLAY) {
      await tx
        .update(t.spaces)
        .set({ icon: item.icon, hoursLabel: item.hoursLabel, rules: item.id === "resident-lounge" ? LOUNGE_RULES : [] })
        .where(eq(t.spaces.id, uid("space", item.id)));
    }
    for (const [ref, f] of docKeys) {
      await tx
        .update(t.documents)
        .set({ storageKey: f.key, mime: f.mime, bytes: f.bytes.byteLength })
        .where(eq(t.documents.id, uid("document", ref)));
    }
    for (const [k, f] of agreementKeys) {
      const [spaceRef, version] = k.split(":");
      await tx
        .update(t.spaceAgreements)
        .set({ storageKey: f.key, mime: f.mime, bytes: f.bytes.byteLength })
        .where(eq(t.spaceAgreements.id, uid("space_agreement", `${spaceRef}:${version}`)));
    }
    for (const [id, f] of renewalKeys) {
      await tx.update(t.renewalUploadFiles).set({ storageKey: f.key }).where(eq(t.renewalUploadFiles.id, id));
    }
  });
  log("Seeded the demo database.");
  return "seeded";
}

/** Empties every app.* table and the seed/ and uploads/ folders, then seeds again. DEMO_MODE only. */
export async function resetDatabase(db: Db, store: ObjectStore, log: (msg: string) => void = () => {}): Promise<void> {
  if (!isDemoMode()) throw new Error("Reset is only available with DEMO_MODE=true.");
  const tables = rowsOf<{ tablename: string }>(await db.execute(sql`select tablename from pg_tables where schemaname = 'app' order by tablename`)).map(
    (r) => r.tablename
  );
  if (tables.length) {
    const list = sql.join(
      tables.map((name) => sql`${sql.identifier("app")}.${sql.identifier(name)}`),
      sql`, `
    );
    await db.execute(sql`truncate table ${list} restart identity cascade`);
  }
  await db.execute(sql.raw(`alter sequence app.ref_seq restart with ${REF_SEQ_START}`));
  log(`Emptied ${tables.length} tables.`);

  const keys = [...(await store.list("seed")), ...(await store.list("uploads"))];
  if (keys.length) await store.remove(keys);
  log(`Deleted ${keys.length} stored files.`);

  await seedDatabase(db, store, log);
}
