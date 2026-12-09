"use client";

// Staff panel data on the client: the scoped state the server rendered, replaced by the
// state each server action returns. Nothing is kept in localStorage; only the building
// selector is remembered for the tab (sessionStorage).

import { createContext, createElement, useCallback, useContext, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import type { AdminState, DemoProfile } from "@/lib/admin/types";

export interface AdminSnapshot {
  state: AdminState;
  profile: DemoProfile;
  /** "all" or a building id. */
  selected: string;
  /** DEMO_MODE: Demo tools, simulations and the demo clock are available. */
  demoMode: boolean;
}

interface AdminData {
  snapshot: AdminSnapshot;
  setState(state: AdminState): void;
  select(buildingId: string): void;
}

const SELECTED_KEY = "jg-admin:building";

const DataContext = createContext<AdminData | null>(null);

const subscribeNothing = () => () => {};
function readSavedBuilding(): string | null {
  try {
    return sessionStorage.getItem(SELECTED_KEY);
  } catch {
    return null;
  }
}

function normalizeSelected(profile: DemoProfile, selected: string, state: AdminState): string {
  if (profile.buildings !== "all") {
    if (profile.buildings.length === 1) return profile.buildings[0];
    return selected === "all" || profile.buildings.includes(selected) ? selected : "all";
  }
  return selected === "all" || state.buildings.some((b) => b.id === selected) ? selected : "all";
}

export function AdminDataProvider({
  initialState,
  profile,
  demoMode,
  children,
}: {
  initialState: AdminState;
  profile: DemoProfile;
  demoMode: boolean;
  children: ReactNode;
}) {
  const [state, setState] = useState(initialState);
  const [fromServer, setFromServer] = useState(initialState);
  // A server refresh (router.refresh, revalidation) brings newer data.
  if (fromServer !== initialState) {
    setFromServer(initialState);
    setState(initialState);
  }
  const [choice, setChoice] = useState<string | null>(null);
  const saved = useSyncExternalStore(subscribeNothing, readSavedBuilding, () => null);
  const selected = normalizeSelected(profile, choice ?? saved ?? "all", state);

  const select = useCallback(
    (buildingId: string) => {
      const next = normalizeSelected(profile, buildingId, state);
      try {
        sessionStorage.setItem(SELECTED_KEY, next);
      } catch {
        /* ignore */
      }
      setChoice(next);
    },
    [profile, state]
  );

  const value = useMemo<AdminData>(
    () => ({ snapshot: { state, profile, selected, demoMode }, setState, select }),
    [state, profile, selected, demoMode, select]
  );
  return createElement(DataContext.Provider, { value }, children);
}

export function useAdminData(): AdminData | null {
  return useContext(DataContext);
}

export function useAdminSnapshot(): AdminSnapshot | null {
  return useContext(DataContext)?.snapshot ?? null;
}
