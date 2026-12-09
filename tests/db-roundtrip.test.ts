// The admin state survives a write → read through the real schema unchanged.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createAdminSeed } from "@/lib/data/admin-demo";
import { ADMIN_STATE_VERSION, type AdminState } from "@/lib/admin/types";
import { readWorld } from "@/lib/db/mappers/world";
import { writeWorldDiff } from "@/lib/db/mappers/persist";
import { createTestDb } from "./helpers/pglite.ts";

function emptyState(like: AdminState): AdminState {
  return {
    ...like,
    version: ADMIN_STATE_VERSION,
    todayIso: "",
    seq: 0,
    buildings: [], units: [], leases: [], residents: [], rent: [], payments: [], bookings: [], keys: [],
    renewals: [], documents: [], announcements: [], feedback: [], spaces: [], outbox: [], audit: [], staff: [], templates: [],
    policies: {} as AdminState["policies"],
  };
}

test("seed round-trips through the database", async () => {
  const { db, close } = await createTestDb();
  try {
    const seed = createAdminSeed();
    seed.seq = Math.max(seed.seq, 10000);
    seed.documents = seed.documents.map((d) => ({ ...d, publicHref: null }));
    await db.transaction((tx) =>
      writeWorldDiff(tx, emptyState(seed), seed, { paymentVersions: new Map() }, { actor: "system", seedBase: new Date("2026-12-01T12:00:00Z") })
    );
    const { state } = await readWorld(db);
    for (const key of Object.keys(seed) as (keyof AdminState)[]) {
      assert.deepEqual(state[key], seed[key], `collection ${key} differs`);
    }
  } finally {
    await close();
  }
});

test("command diffs persist and read back identically", async () => {
  const { db, close } = await createTestDb();
  try {
    const cmd = await import("@/lib/admin/commands");
    const { DEMO_PROFILES } = await import("@/lib/admin/demo-profiles");
    const seed = createAdminSeed();
    seed.seq = Math.max(seed.seq, 10000);
    seed.documents = seed.documents.map((d) => ({ ...d, publicHref: null }));
    await db.transaction((tx) =>
      writeWorldDiff(tx, emptyState(seed), seed, { paymentVersions: new Map() }, { actor: "system", seedBase: new Date("2026-12-01T12:00:00Z") })
    );
    const ctx = { profile: DEMO_PROFILES[0], now: new Date("2026-12-04T15:30:00Z") };
    const steps: ((s: AdminState) => { ok: boolean; state?: AdminState; error?: string })[] = [
      (s) => cmd.generateDemoRequests(s, ctx),
      (s) => cmd.approveBooking(s, ctx, s.bookings.find((b) => b.status === "pending_approval")!.id),
      (s) => cmd.refundPayment(s, ctx, s.payments.find((p) => p.purpose === "extra_key" && p.status === "paid")!.id, 2500, "Duplicate key"),
      (s) => cmd.uploadDocument(s, ctx, { group: "bld", title: "Test notice", meta: "PDF", buildings: ["the-fleet"], leaseId: null, fileName: "notice.pdf", sizeBytes: 2048 }),
      (s) => cmd.removeDocument(s, ctx, s.documents.find((d) => d.title === "Test notice")!.id),
      (s) => cmd.replyFeedback(s, ctx, s.feedback.find((f) => f.sender.kind === "resident")!.id, "Thanks, we are on it."),
      (s) => cmd.addBookingNote(s, ctx, s.bookings[0].id, "Called resident"),
      (s) => cmd.waiveLateFee(s, ctx, s.rent.find((c) => c.lateFeeCents > 0 && !c.waivedReason && c.payments.reduce((n, p) => n + p.amountCents, 0) < c.rentCents + c.lateFeeCents)!.id, "Bank delay"),
      (s) => cmd.setDemoDate(s, ctx, "2027-01-03"),
    ];
    for (const step of steps) {
      const world = await readWorld(db);
      const res = step(world.state);
      assert.ok(res.ok, res.error);
      await db.transaction((tx) => writeWorldDiff(tx, world.state, res.state!, world.meta, { actor: "staff:admin", refundReason: "Duplicate key" }));
      const again = await readWorld(db);
      for (const key of Object.keys(res.state!) as (keyof AdminState)[]) {
        assert.deepEqual(again.state[key], res.state![key], `collection ${key} differs`);
      }
    }
  } finally {
    await close();
  }
});
