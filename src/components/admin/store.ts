// Browser-only store of the staff-panel simulator. Module singleton + useSyncExternalStore.
// Never read during SSR: the server snapshot is null and the UI waits for mount.

import { useSyncExternalStore } from "react";
import { IDENTITY_KEY, LocalAdminRepository, STATE_KEY, type AdminRepository } from "@/lib/admin/demo-repository";
import { resolveProfile } from "@/lib/admin/demo-profiles";
import { AUTH_BYPASS, BYPASS_ADMIN_EMAIL } from "@/lib/auth/bypass";
import type { AdminState, CommandContext, CommandResult, DemoProfile } from "@/lib/admin/types";
import { forgetUploads } from "@/lib/admin/files";

export interface AdminSnapshot {
  state: AdminState;
  profile: DemoProfile | null;
  /** "all" or a building id. */
  selected: string;
  recovered: boolean;
}

const SELECTED_KEY = "jg-admin-demo:building";

let repo: AdminRepository | null = null;
let snap: AdminSnapshot | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

function readIdentity(): string | null {
  try {
    return sessionStorage.getItem(IDENTITY_KEY) ?? localStorage.getItem(IDENTITY_KEY);
  } catch {
    return null;
  }
}

function init(): AdminSnapshot {
  if (snap) return snap;
  repo = new LocalAdminRepository(window.localStorage);
  const { state, recovered } = repo.load();
  const email = readIdentity() ?? (AUTH_BYPASS ? BYPASS_ADMIN_EMAIL : null);
  const profile = email ? resolveProfile(email) : null;
  let selected = "all";
  try {
    selected = sessionStorage.getItem(SELECTED_KEY) ?? "all";
  } catch {
    /* ignore */
  }
  snap = { state, profile, selected: normalizeSelected(profile, selected, state), recovered };
  if (recovered) repo.save(state);
  window.addEventListener("storage", (e) => {
    if (e.key === STATE_KEY && repo && snap) {
      snap = { ...snap, state: repo.load().state };
      emit();
    }
  });
  return snap;
}

function normalizeSelected(profile: DemoProfile | null, selected: string, state: AdminState): string {
  if (!profile) return "all";
  if (profile.buildings !== "all") {
    if (profile.buildings.length === 1) return profile.buildings[0];
    return selected === "all" || profile.buildings.includes(selected) ? selected : "all";
  }
  return selected === "all" || state.buildings.some((b) => b.id === selected) ? selected : "all";
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

function getSnapshot() {
  return typeof window === "undefined" ? null : init();
}

function getServerSnapshot() {
  return null;
}

export function useAdminSnapshot(): AdminSnapshot | null {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

function set(next: Partial<AdminSnapshot>) {
  const cur = init();
  snap = { ...cur, ...next };
  if (next.state && repo) repo.save(next.state);
  emit();
}

export const adminStore = {
  get: () => init(),

  /** Runs a pure command with the current demo identity; persists on success. */
  run<T>(fn: (state: AdminState, ctx: CommandContext) => CommandResult<T>): CommandResult<T> {
    const cur = init();
    if (!cur.profile) return { ok: false, error: "Sign in with a demo profile first." };
    const res = fn(cur.state, { profile: cur.profile });
    if (res.ok) set({ state: res.state });
    return res;
  },

  /** Demo identity only. Never touches the resident portal session (jg_session). */
  signIn(email: string, remember: boolean): DemoProfile | null {
    const profile = resolveProfile(email);
    if (!profile) return null;
    try {
      localStorage.removeItem(IDENTITY_KEY);
      sessionStorage.removeItem(IDENTITY_KEY);
      (remember ? localStorage : sessionStorage).setItem(IDENTITY_KEY, profile.email);
    } catch {
      /* in-memory only */
    }
    const cur = init();
    set({ profile, selected: normalizeSelected(profile, "all", cur.state) });
    return profile;
  },

  signOut() {
    try {
      localStorage.removeItem(IDENTITY_KEY);
      sessionStorage.removeItem(IDENTITY_KEY);
      sessionStorage.removeItem(SELECTED_KEY);
    } catch {
      /* ignore */
    }
    set({ profile: null, selected: "all" });
  },

  select(buildingId: string) {
    const cur = init();
    const selected = normalizeSelected(cur.profile, buildingId, cur.state);
    try {
      sessionStorage.setItem(SELECTED_KEY, selected);
    } catch {
      /* ignore */
    }
    set({ selected });
  },

  /** Restores the seed: data, counters, audit and Outbox of the panel only. */
  reset() {
    if (!repo) init();
    const state = repo!.reset();
    forgetUploads();
    set({ state, recovered: false });
    repo!.save(state);
  },

  dismissRecovered() {
    set({ recovered: false });
  },
};
