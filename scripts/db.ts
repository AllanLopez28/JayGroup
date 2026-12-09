// Database scripts: npm run db:migrate | db:seed | db:reset.
// They use DATABASE_URL_DIRECT (Supabase session pooler, port 5432). Connection strings
// and keys are never printed.

import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import * as schema from "@/lib/db/schema";
import { setDbOverride, type Db } from "@/lib/db/client";
import { getDirectDatabaseUrl } from "@/lib/env";

const command = process.argv[2];

async function main() {
  if (!["migrate", "seed", "reset"].includes(command ?? "")) {
    console.error("Usage: node scripts/db.ts <migrate|seed|reset>");
    process.exitCode = 1;
    return;
  }
  const client = postgres(getDirectDatabaseUrl(), { max: 1, prepare: false, onnotice: () => {}, connect_timeout: 15 });
  const db = drizzle(client, { schema }) as unknown as Db;
  setDbOverride(db);
  try {
    if (command === "migrate") {
      await migrate(drizzle(client, { schema }), { migrationsFolder: "./drizzle" });
      console.log("Migrations applied.");
      return;
    }
    const { getObjectStore } = await import("@/lib/storage");
    const { seedDatabase, resetDatabase } = await import("@/lib/db/seed");
    const log = (m: string) => console.log(m);
    const store = getObjectStore();
    if (store.ensureBucket) log(`Storage bucket: ${await store.ensureBucket()} (private)`);
    if (command === "seed") await seedDatabase(db, store, log);
    else await resetDatabase(db, store, log);
  } finally {
    setDbOverride(null);
    await client.end({ timeout: 5 });
  }
}

main().catch((err: unknown) => {
  // Only the message: driver errors can carry connection details in other fields.
  const message = err instanceof Error ? err.message : String(err);
  console.error(`db:${command} failed: ${message.replace(/postgres(ql)?:\/\/\S+/g, "postgres://***")}`);
  process.exitCode = 1;
});
