"use client";

import { useRef, type ReactNode } from "react";
import { useFacadeReel } from "@/hooks/useFacadeReel";
import { facadeSlides } from "@/lib/data/hero";
import styles from "./HeroFacadeReel.module.css";

export function HeroFacadeReel({ children }: { children: ReactNode }) {
  const root = useRef<HTMLElement>(null);
  useFacadeReel(root);
  return (
    <section
      className={styles.hero}
      ref={root}
      tabIndex={0}
      aria-roledescription="carousel"
      aria-label="Featured buildings"
    >
      <div className={styles.backdrop} data-backdrop aria-hidden="true">
        {facadeSlides.map((s) => (
          <div
            key={s.buildingId}
            style={{ backgroundImage: `url("${s.src}")` }}
          />
        ))}
      </div>
      <canvas className={styles.stage} aria-hidden="true" />
      <div className={styles.fallback} data-fallback aria-hidden="true" />
      <div className={styles.bottom}>
        <div className={`${styles.copy} ${styles.ui}`}>{children}</div>
        <div
          className={`${styles.segs} ${styles.ui}`}
          role="tablist"
          aria-label="Choose a building"
        >
          {facadeSlides.map((s, i) => (
            <button
              key={s.buildingId}
              type="button"
              role="tab"
              aria-selected={i === 0}
              aria-label={s.full}
              className={styles.seg}
            >
              <span>{String(i + 1).padStart(2, "0")}</span>
              <i>
                <b />
              </i>
            </button>
          ))}
        </div>
        <div className={`${styles.side} ${styles.ui}`} aria-hidden="true">
          <span className={styles.hint}>
            <span className={styles.line} />
            Drag to explore
          </span>
          <span className={styles.count}>
            <span className={styles.roll} data-counter>
              <span>01</span>
            </span>
            <span className={styles.sep}>/</span>
            {String(facadeSlides.length).padStart(2, "0")}
          </span>
        </div>
      </div>
      <div className={styles.cursor} data-cursor aria-hidden="true">
        <span className={styles.arrows}>
          <span>←</span>
          <span>Drag</span>
          <span>→</span>
        </span>
      </div>
      <div className={styles.grain} />
      <p className="sr-only" aria-live="polite">
        {facadeSlides[0].full}
      </p>
    </section>
  );
}
