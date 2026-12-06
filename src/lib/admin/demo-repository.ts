// Persistence of the staff-panel simulator. DEMO ONLY: one browser, one snapshot in
// localStorage, never synced and never shared with the resident portal.
// TODO(data): replace LocalAdminRepository with a server repository (database + auth).

import { createAdminSeed } from "@/lib/data/admin-demo";
import { isIsoDate } from "@/lib/admin/time";
import { ADMIN_STATE_VERSION, type AdminState } from "@/lib/admin/types";

export interface AdminRepository {
  /** Reads the stored snapshot, or the seed if there is none or it is incompatible. */
  load(): { state: AdminState; recovered: boolean };
  save(state: AdminState): void;
  reset(): AdminState;
}

export const STATE_KEY = "jg-admin-demo:state";
export const IDENTITY_KEY = "jg-admin-demo:identity";

const ARRAY_KEYS = [
  "buildings",
  "units",
  "leases",
  "residents",
  "rent",
  "payments",
  "bookings",
  "keys",
  "renewals",
  "documents",
  "announcements",
  "feedback",
  "spaces",
  "outbox",
  "audit",
  "staff",
  "templates",
] as const satisfies readonly (keyof AdminState)[];

function hasIds(list: unknown): boolean {
  return Array.isArray(list) && list.every((x) => !!x && typeof x === "object" && typeof (x as { id?: unknown }).id === "string");
}

/** Structural check of a parsed snapshot. Deliberately strict: anything odd → seed. */
export function isValidSnapshot(value: unknown): value is AdminState {
  if (!value || typeof value !== "object") return false;
  const s = value as Record<string, unknown>;
  if (s.version !== ADMIN_STATE_VERSION) return false;
  if (!isIsoDate(s.todayIso)) return false;
  if (typeof s.seq !== "number" || !Number.isFinite(s.seq)) return false;
  if (!ARRAY_KEYS.every((k) => hasIds(s[k]))) return false;
  const p = s.policies as Record<string, unknown> | undefined;
  if (!p || typeof p !== "object") return false;
  if (!["bookingApprovalDays", "lateFeeCents", "lateFeeGraceDays", "keySlaBusinessDays", "keyPriceCents", "maxKeysPerRequest", "renewalLeadDays"].every((k) => typeof p[k] === "number")) {
    return false;
  }
  // Anonymous feedback must not carry an identity.
  const fb = s.feedback as { sender?: { kind?: string; residentId?: unknown } }[];
  if (!fb.every((f) => f.sender && (f.sender.kind === "resident" ? typeof f.sender.residentId === "string" : f.sender.kind === "anonymous" && !("residentId" in f.sender)))) {
    return false;
  }
  return true;
}

export class LocalAdminRepository implements AdminRepository {
  private readonly storage: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  constructor(storage: Pick<Storage, "getItem" | "setItem" | "removeItem">) {
    this.storage = storage;
  }

  load() {
    try {
      const raw = this.storage.getItem(STATE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (isValidSnapshot(parsed)) return { state: parsed, recovered: false };
        return { state: createAdminSeed(), recovered: true };
      }
    } catch {
      return { state: createAdminSeed(), recovered: true };
    }
    return { state: createAdminSeed(), recovered: false };
  }

  save(state: AdminState) {
    try {
      // Only JSON data: no passwords, no file bytes (uploads keep metadata only).
      this.storage.setItem(STATE_KEY, JSON.stringify(state));
    } catch {
      // Storage full or blocked: the demo keeps working in memory.
    }
  }

  reset() {
    this.storage.removeItem(STATE_KEY);
    return createAdminSeed();
  }
}

/** In-memory repository for tests. */
export class MemoryAdminRepository implements AdminRepository {
  private raw: string | null = null;
  load() {
    if (!this.raw) return { state: createAdminSeed(), recovered: false };
    const parsed: unknown = JSON.parse(this.raw);
    return isValidSnapshot(parsed) ? { state: parsed, recovered: false } : { state: createAdminSeed(), recovered: true };
  }
  save(state: AdminState) {
    this.raw = JSON.stringify(state);
  }
  reset() {
    this.raw = null;
    return createAdminSeed();
  }
  /** Test helper. */
  setRaw(raw: string) {
    this.raw = raw;
  }
}
