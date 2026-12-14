"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import type { SpaceStatus } from "@/lib/types";
import styles from "./Commercial.module.css";

const filters = [
  { label: "All", matches: () => true },
  { label: "Available now", matches: (status: SpaceStatus) => status === "available" },
  { label: "Leased", matches: (status: SpaceStatus) => status === "leased" },
  { label: "Inquire or coming soon", matches: (status: SpaceStatus) => status === "inquire" || status === "development" },
] as const;

type SpaceFilter = { key: number; matches: (status: SpaceStatus) => boolean };

const FilterContext = createContext<SpaceFilter>({ key: 0, matches: () => true });

/** The active filter: `key` changes on every switch, `matches` tests a space status. */
export function useSpaceFilter() {
  return useContext(FilterContext);
}

/** "N spaces" for one building, following the active filter. */
export function FilteredCount({ statuses }: { statuses: SpaceStatus[] }) {
  const { matches } = useSpaceFilter();
  const count = statuses.filter(matches).length;
  return <>{count} {count === 1 ? "space" : "spaces"}</>;
}

/**
 * One building block: hidden when the filter leaves it empty, revealed once when it scrolls in
 * (header, then cards), and given a short fade when the filter changes.
 */
export function FilteredBlock({ statuses, ...props }: { statuses: SpaceStatus[] } & ComponentPropsWithoutRef<"article">) {
  const { key, matches } = useSpaceFilter();
  const ref = useRef<HTMLElement>(null);
  const hidden = !statuses.some(matches);
  const lastKey = useRef(key);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") {
      node.dataset.in = "";
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      node.dataset.in = "";
      observer.disconnect();
    }, { rootMargin: "0px 0px -12% 0px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const node = ref.current;
    if (lastKey.current === key || !node || hidden) return;
    lastKey.current = key;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    node.animate(
      reduce ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }],
      { duration: reduce ? 150 : 450, easing: "cubic-bezier(.23, 1, .32, 1)" },
    );
  }, [key, hidden]);

  return <article ref={ref} hidden={hidden} {...props} />;
}

export function CommercialList({ statuses, children }: { statuses: SpaceStatus[]; children: ReactNode }) {
  const [active, setActive] = useState(0);
  const { matches } = filters[active];
  const visible = statuses.filter(matches).length;

  return (
    <FilterContext.Provider value={{ key: active, matches }}>
      <header className={styles.listHeader}>
        <div>
          <p className={`${styles.kicker} ${styles.enter}`}>Retail &amp; Commercial</p>
          <h1 className={`h-l ${styles.listTitle} ${styles.enter}`}>Space for <em>neighborhood business</em></h1>
        </div>
        <p className={`${styles.lede} ${styles.enter}`}>
          Ground-floor and lower-level spaces across our buildings, from storefronts on Atlantic Avenue to community facility space in Hamilton Heights.
        </p>
      </header>
      <ul className={`${styles.filters} ${styles.enter}`} aria-label="Filter spaces">
        {filters.map((filter, index) => (
          <li key={filter.label}>
            <button type="button" aria-pressed={index === active} onClick={() => setActive(index)}>
              {filter.label} <span>{statuses.filter(filter.matches).length}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="sr-only" role="status">{visible} {visible === 1 ? "space" : "spaces"}</p>
      <div className={styles.inventory}>
        {children}
        {visible === 0 && <p className={styles.empty}>No spaces match this filter.</p>}
      </div>
    </FilterContext.Provider>
  );
}
