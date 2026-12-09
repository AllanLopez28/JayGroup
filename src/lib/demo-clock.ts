import "server-only";

// One clock for the portal and the staff panel. DEMO_MODE=true → the date stored in
// settings.demo_clock (moved forward from Demo tools); otherwise the real New York date.

import { cache } from "react";
import { eq } from "drizzle-orm";
import { realTodayIso } from "@/lib/clock";
import { getDb } from "@/lib/db/client";
import * as t from "@/lib/db/schema";
import { demoNow } from "@/lib/db/tz";
import { getDataMode, isDemoMode } from "@/lib/env";

/** Seed date of the demo clock (also the memory-mode clock). */
export const DEMO_CLOCK_START = "2026-12-04";

export const getToday = cache(async (): Promise<string> => {
  if (!isDemoMode()) return realTodayIso();
  if (getDataMode() === "memory") return DEMO_CLOCK_START;
  const [row] = await getDb().select({ value: t.settings.value }).from(t.settings).where(eq(t.settings.key, "demo_clock"));
  const iso = (row?.value as { todayIso?: unknown } | undefined)?.todayIso;
  return typeof iso === "string" && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : DEMO_CLOCK_START;
});

/** Business "now": the clock date with the real New York time of day. */
export async function getNow(): Promise<Date> {
  return isDemoMode() ? demoNow(await getToday()) : new Date();
}
