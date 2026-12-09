import "server-only";

import { drizzle } from "drizzle-orm/postgres-js";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import postgres from "postgres";
import { getDatabaseUrl } from "@/lib/env";
import * as schema from "@/lib/db/schema";

export type Schema = typeof schema;
/** Any Drizzle Postgres database (postgres.js at runtime, PGlite in tests). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Db = PgDatabase<PgQueryResultHKT, Schema, any>;

const globalForDb = globalThis as unknown as {
  __jgDb?: Db;
  __jgDbOverride?: Db;
};

/**
 * Server-only singleton. Transaction pooler (6543) needs prepared statements off;
 * a single connection per serverless instance keeps the pool small.
 */
export function getDb(): Db {
  if (globalForDb.__jgDbOverride) {
    return globalForDb.__jgDbOverride;
  }
  if (!globalForDb.__jgDb) {
    const client = postgres(getDatabaseUrl(), {
      prepare: false,
      max: process.env.VERCEL ? 1 : 5,
      idle_timeout: 20,
      connect_timeout: 10,
      // Never print connection details or query parameters.
      onnotice: () => {},
    });
    globalForDb.__jgDb = drizzle(client, { schema }) as unknown as Db;
  }
  return globalForDb.__jgDb;
}

/** Tests and scripts inject another database (PGlite or a direct connection). */
export function setDbOverride(db: Db | null): void {
  globalForDb.__jgDbOverride = db ?? undefined;
}
