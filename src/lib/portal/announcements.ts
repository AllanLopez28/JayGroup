import "server-only";

import { inArray } from "drizzle-orm";
import { announcementVisibleTo } from "@/lib/admin/selectors";
import { getDb } from "@/lib/db/client";
import { uid } from "@/lib/db/ids";
import * as t from "@/lib/db/schema";
import { getDataMode } from "@/lib/env";
import type { ResidentActionContext } from "@/lib/portal/context";

export async function markAnnouncementsRead(ctx: ResidentActionContext, refs: string[]): Promise<void> {
  if (getDataMode() === "memory") return;
  const visible = new Set(
    ctx.state.announcements.filter((a) => announcementVisibleTo(ctx.state, a, ctx.residentRef)).map((a) => a.id)
  );
  const allowed = refs.filter((r) => visible.has(r));
  if (!allowed.length) return;
  const rows = await getDb().select({ id: t.announcements.id }).from(t.announcements).where(inArray(t.announcements.ref, allowed));
  if (!rows.length) return;
  await getDb()
    .insert(t.announcementReads)
    .values(rows.map((r) => ({ announcementId: r.id, residentId: uid("resident", ctx.residentRef), readAt: ctx.now })))
    .onConflictDoNothing();
}
