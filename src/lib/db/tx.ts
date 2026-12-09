import "server-only";

import { sql } from "drizzle-orm";
import { getDb, type Db } from "@/lib/db/client";

/** Transaction handle: same query API as the database. */
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export type DbOrTx = Db | Tx;

/** Arbitrary constant for pg_advisory_xact_lock: serializes demo writes. */
const DEMO_WRITE_LOCK = 4_270_311;

export async function withTx<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return getDb().transaction(fn);
}

/** Transaction that holds the demo write lock until commit or rollback. */
export async function withWriteLock<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return getDb().transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${DEMO_WRITE_LOCK})`);
    return fn(tx);
  });
}

/** Next value of the shared reference sequence (BK-…, KR-…, PAY-…). Call inside withWriteLock. */
export async function nextRefNumber(tx: DbOrTx): Promise<number> {
  const res = await tx.execute<{ n: string | number }>(sql`select nextval('app.ref_seq') as n`);
  const rows = (Array.isArray(res) ? res : (res as { rows: { n: string | number }[] }).rows) as { n: string | number }[];
  return Number(rows[0].n);
}

/** Rows of a raw `execute` on either driver (postgres.js returns an array, PGlite { rows }). */
export function rowsOf<T>(res: unknown): T[] {
  if (Array.isArray(res)) return res as T[];
  return ((res as { rows?: T[] }).rows ?? []) as T[];
}
