import "server-only";

// Insert-only audit rows written outside the admin command path (portal actions,
// sessions, webhooks). Refs come from the shared sequence: call inside withWriteLock.

import { uid } from "@/lib/db/ids";
import * as t from "@/lib/db/schema";
import { nextRefNumber, type Tx } from "@/lib/db/tx";
import type { AuditEntity } from "@/lib/admin/types";

export interface AuditInput {
  actor: string;
  entity: AuditEntity;
  targetRef: string;
  action: string;
  change?: string | null;
  /** Building ref, or null for "all buildings". */
  buildingRef: string | null;
  at: Date;
}

export async function insertAudit(tx: Tx, a: AuditInput): Promise<string> {
  const ref = `AU-${await nextRefNumber(tx)}`;
  await tx.insert(t.auditLog).values({
    id: uid("audit", ref),
    ref,
    at: a.at,
    actor: a.actor,
    entity: a.entity,
    targetRef: a.targetRef,
    action: a.action,
    change: a.change ?? null,
    buildingId: a.buildingRef ? uid("building", a.buildingRef) : null,
  });
  return ref;
}
