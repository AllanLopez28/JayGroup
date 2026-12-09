import "server-only";

// Readable references (KR-10012, BK-10013, PAY-10014…) generated on the server from the
// shared sequence app.ref_seq. Never from the client.

import { getDataMode } from "@/lib/env";
import { nextRefNumber, withWriteLock } from "@/lib/db/tx";

export type RefPrefix = "KR" | "BK" | "PAY" | "FB" | "OB" | "AU" | "D" | "Q";

const g = globalThis as unknown as { __jgMemoryRef?: number };

export async function allocateRef(prefix: RefPrefix): Promise<string> {
  if (getDataMode() === "memory") {
    g.__jgMemoryRef = (g.__jgMemoryRef ?? 10000) + 1;
    return `${prefix}-${g.__jgMemoryRef}`;
  }
  // Same lock as admin commands, so a ref is never handed out twice.
  const n = await withWriteLock((tx) => nextRefNumber(tx));
  return `${prefix}-${n}`;
}
