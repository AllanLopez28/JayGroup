"use client";

import type { CSSProperties } from "react";
import { DirectoryCard } from "@/components/sections/directory/DirectoryCard";
import { Eyebrow } from "@/components/ui/Eyebrow";
import { useDirectoryFilter } from "@/hooks/useDirectoryFilter";
import type { DirectorySectionCopy } from "@/lib/data/directory";
import type { DirectoryEntry } from "@/lib/types";

export interface DirectoryInteractiveProps {
  entries: readonly DirectoryEntry[];
  copy: DirectorySectionCopy;
}

export function DirectoryInteractive({ entries, copy }: DirectoryInteractiveProps) {
  const { category, setCategory, neighborhood, clearNeighborhood, filteredEntries } = useDirectoryFilter(entries);
  const count = filteredEntries.length;
  const filterKey = `${category}-${neighborhood?.neighborhood ?? ""}-${neighborhood?.borough ?? ""}`;

  return (
    <div className="dir-grid">
      <div className="dir-intro">
        <Eyebrow className="dir-eyebrow">{copy.eyebrow}</Eyebrow>
        <h2 className="h-l dir-title">{copy.titlePrefix} <em>{copy.titleEmphasis}</em></h2>
        <p className="dir-description">{copy.description}</p>
        <div className="dir-filters" role="group" aria-label={copy.filterLabel}>
          {copy.filters.map((filter) => (
            <button
              key={filter.category}
              type="button"
              aria-pressed={category === filter.category}
              aria-controls="directory-list"
              onClick={() => setCategory(filter.category)}
            >
              {filter.label}
            </button>
          ))}
        </div>
        <div className="dir-count" role="status" aria-live="polite" aria-atomic="true">
          <span>
            {count} {count === 1 ? copy.count.singular : copy.count.plural}
            {neighborhood && ` ${copy.count.neighborhoodPrefix} ${neighborhood.neighborhood}, ${neighborhood.borough}`}
          </span>
          {neighborhood && <button type="button" className="dir-clear" onClick={clearNeighborhood}>{copy.clearLabel}</button>}
        </div>
      </div>
      <ul id="directory-list" className="dir-list" role="list">
        {filteredEntries.map((entry, index) => (
          <li key={`${filterKey}-${entry.id}`} className="dir-item" style={{ "--dir-index": index } as CSSProperties}>
            <DirectoryCard entry={entry} tag={copy.tags[entry.category]} />
          </li>
        ))}
        {count === 0 && <li className="dir-empty">{copy.emptyText}</li>}
      </ul>
    </div>
  );
}
