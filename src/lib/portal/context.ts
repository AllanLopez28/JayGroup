import "server-only";

// Who is acting in a resident action, resolved on the server from the signed cookie and
// the database. The client never sends resident, lease, building or price data.

import * as sel from "@/lib/admin/selectors";
import type { AdminState } from "@/lib/admin/types";
import { getWritableSession, type ResidentSession } from "@/lib/auth/session";
import { getNow, getToday } from "@/lib/demo-clock";
import { pricingCatalogFromState, type PricingCatalog } from "@/lib/payments/pricing";
import { getWorldState } from "@/lib/portal/data";

export interface ResidentActionContext {
  session: ResidentSession;
  residentRef: string;
  leaseRef: string;
  buildingRef: string;
  unitLabel: string;
  /** Where a Checkout receipt would go (null → Stripe asks for it). */
  email: string | null;
  teamEmail: string;
  today: string;
  now: Date;
  catalog: PricingCatalog;
  state: AdminState;
}

export const SIGN_IN_AGAIN = "Please sign in again to continue.";

export async function requireResident(): Promise<{ ok: true; ctx: ResidentActionContext } | { ok: false; error: string }> {
  const res = await getWritableSession();
  if (!res.ok) return res;
  const session = res.session;
  const [state, today, now] = await Promise.all([getWorldState(), getToday(), getNow()]);
  const rc = sel.residentContext(state, session.residentId);
  if (!rc) return { ok: false, error: SIGN_IN_AGAIN };
  return {
    ok: true,
    ctx: {
      session,
      residentRef: rc.resident.id,
      leaseRef: rc.lease.id,
      buildingRef: rc.building.id,
      unitLabel: `Unit ${rc.unit}`,
      email: rc.resident.email,
      teamEmail: rc.building.teamEmail,
      today,
      now,
      catalog: pricingCatalogFromState(state, rc.building.id),
      state,
    },
  };
}
