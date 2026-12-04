import { useCallback, useMemo, useState } from "react";
import type { DirectoryCategory, DirectoryEntry } from "@/lib/types";

export type DirectoryNeighborhood = Pick<DirectoryEntry, "neighborhood" | "borough">;

export function useDirectoryFilter(entries: readonly DirectoryEntry[]) {
  const [category, setCategory] = useState<DirectoryCategory | "all">("all");
  const [neighborhood, setNeighborhood] = useState<DirectoryNeighborhood | null>(null);
  const clearNeighborhood = useCallback(() => setNeighborhood(null), []);
  const filteredEntries = useMemo(
    () => entries.filter((entry) =>
      (category === "all" || entry.category === category) &&
      (!neighborhood || (entry.neighborhood === neighborhood.neighborhood && entry.borough === neighborhood.borough))
    ),
    [entries, category, neighborhood],
  );

  return { category, setCategory, neighborhood, setNeighborhood, clearNeighborhood, filteredEntries };
}
