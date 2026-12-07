"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import type { CSSProperties } from "react";
import { ArrowIcon } from "@/components/ui/ArrowIcon";
import { Eyebrow } from "@/components/ui/Eyebrow";
import type { CommercialBuilding } from "@/lib/types";
import { formatSf } from "./formatSf";
import styles from "./Commercial.module.css";

const filters = [
  { label: "All", matches: () => true },
  { label: "Available now", matches: (building: CommercialBuilding) => building.spaces.some(({ status }) => status === "available") },
  { label: "With tenants", matches: (building: CommercialBuilding) => building.spaces.some(({ status }) => status === "leased") },
  { label: "In development", matches: (building: CommercialBuilding) => building.state === "development" },
];

export function RetailInventory({ buildings }: { buildings: CommercialBuilding[] }) {
  const [selection, setSelection] = useState({ index: 0, revision: 0 });
  const visible = buildings.filter(filters[selection.index].matches);

  return (
    <>
      <header className={styles.listHeader}>
        <div className={styles.listHeading}>
          <div className={styles.reveal} data-reveal>
            <Eyebrow className={styles.kicker}>Retail &amp; Commercial</Eyebrow>
          </div>
          <h2 id="retail-heading" className={`${styles.listTitle} ${styles.reveal}`} data-reveal style={{ "--delay": "80ms" } as CSSProperties}>
            Space for <em>neighborhood business</em>
          </h2>
        </div>
        <p className={`${styles.lede} ${styles.reveal}`} data-reveal style={{ "--delay": "160ms" } as CSSProperties}>
          Ground-floor and lower-level spaces across our buildings, from storefronts on Atlantic Avenue to community facility space in Hamilton Heights.
        </p>
        <ul className={`${styles.filters} ${styles.reveal}`} aria-label="Filter spaces" data-reveal style={{ "--delay": "240ms" } as CSSProperties}>
          {filters.map(({ label, matches }, index) => (
            <li key={label}>
              <button
                type="button"
                aria-pressed={index === selection.index}
                onClick={() => setSelection((current) => current.index === index
                  ? current
                  : { index, revision: current.revision + 1 })}
              >
                {label} <span>{buildings.filter(matches).length}</span>
              </button>
            </li>
          ))}
        </ul>
      </header>
      <p className="sr-only" role="status">{visible.length} {visible.length === 1 ? "building" : "buildings"}</p>
      <ol key={selection.revision} className={styles.inventory}>
        {visible.map((building, index) => (
          <li
            key={building.slug}
            className={selection.revision ? styles.filterIn : styles.reveal}
            data-reveal={selection.revision ? undefined : true}
            style={{ "--delay": `${selection.revision ? index * 40 : 320 + index * 70}ms` } as CSSProperties}
          >
            <Link href={`/commercial/${building.slug}`} scroll={false} className={styles.row} data-commercial-row>
              <span className={styles.thumbnail}>
                <Image src={building.heroImage.src} alt={building.heroImage.alt} fill sizes="(max-width: 600px) 96px, (max-width: 1100px) 120px, 150px" />
              </span>
              <span className={styles.rowName}>
                <span className={styles.neighborhood}>{building.neighborhood}</span>
                <strong>{building.name}</strong>
              </span>
              <span className={styles.category}>{building.category}</span>
              <span className={styles.rowSize} data-text={building.totalSf.value === null || undefined}>
                {formatSf(building.totalSf)}{building.totalSf.value !== null && <small>SF</small>}
              </span>
              <span className={styles.rowStatus} data-status={building.state}>
                <strong>{building.summary}</strong>
                <span>{building.summaryNote}</span>
              </span>
              <span className={styles.rowArrow}><ArrowIcon /></span>
            </Link>
          </li>
        ))}
      </ol>
      {visible.length === 0 && <p className={styles.empty}>No buildings match this filter.</p>}
    </>
  );
}
