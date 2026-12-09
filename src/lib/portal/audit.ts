import "server-only";

// Audit of staff previews of the resident portal ("View as resident").

import { actorOf } from "@/lib/admin/demo-profiles";
import { getResidentIdentity, getStaff } from "@/lib/auth/directory";
import { insertAudit } from "@/lib/db/audit";
import { withWriteLock } from "@/lib/db/tx";
import { getNow } from "@/lib/demo-clock";
import { getDataMode } from "@/lib/env";

export async function recordSessionAudit(staffRef: string, residentRef: string, kind: "enter" | "exit"): Promise<void> {
  if (getDataMode() === "memory") return;
  const [staff, resident] = await Promise.all([getStaff(staffRef), getResidentIdentity(residentRef)]);
  if (!staff || !resident) return;
  const at = await getNow();
  await withWriteLock((tx) =>
    insertAudit(tx, {
      actor: actorOf(staff),
      entity: "session",
      targetRef: resident.id,
      action: kind === "enter" ? `Started resident preview as ${resident.fullName} (read only)` : `Ended resident preview of ${resident.fullName}`,
      buildingRef: resident.buildingId,
      at,
    })
  );
}
