// Unified seed: idempotent, files in storage, extras the admin state does not carry.

import { test } from "node:test";
import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import * as t from "@/lib/db/schema";
import { uid } from "@/lib/db/ids";
import { readWorld } from "@/lib/db/mappers/world";
import { buildSeedState, resetDatabase, seedDatabase } from "@/lib/db/seed";
import { createMemoryStore } from "@/lib/storage";
import { createTestDb } from "./helpers/pglite.ts";

test("seed is idempotent, stores files and can be reset", async () => {
  const { db, close } = await createTestDb();
  const store = createMemoryStore();
  try {
    assert.equal(await seedDatabase(db, store), "seeded");
    assert.equal(await seedDatabase(db, store), "skipped");

    const { state } = await readWorld(db);
    assert.deepEqual(state.residents, buildSeedState().residents);
    assert.equal(state.todayIso, "2026-12-04");

    const docs = await db.select().from(t.documents);
    assert.ok(docs.length > 0);
    for (const d of docs) {
      assert.ok(d.storageKey?.startsWith("seed/documents/"), `document ${d.ref} has a storage key`);
      const bytes = await store.get(d.storageKey!);
      assert.ok(bytes && new TextDecoder().decode(bytes.slice(0, 5)) === "%PDF-");
    }
    const demo = await db.select().from(t.portalAccounts).where(eq(t.portalAccounts.demoLogin, true));
    assert.equal(demo.length, 3);
    const [lounge] = await db.select().from(t.spaces).where(eq(t.spaces.id, uid("space", "resident-lounge")));
    assert.equal(lounge.icon, "lounge");
    assert.ok(lounge.rules.length > 0);
    const staff = await db.select().from(t.staffUsers).where(eq(t.staffUsers.demoProfile, true));
    assert.equal(staff.length, 4);

    // Reset wipes runtime uploads and changes.
    await store.put("uploads/documents/x.pdf", new Uint8Array([1]), "application/pdf");
    await db.update(t.residents).set({ phone: "changed" }).where(eq(t.residents.id, uid("resident", "dr")));
    await resetDatabase(db, store);
    assert.equal(await store.get("uploads/documents/x.pdf"), null);
    const [dr] = await db.select().from(t.residents).where(eq(t.residents.id, uid("resident", "dr")));
    assert.notEqual(dr.phone, "changed");
  } finally {
    await close();
  }
});
