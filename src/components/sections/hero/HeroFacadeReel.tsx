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
      {/* Plain-text building name for phones (and the no-WebGL fallback) */}
      <div className={styles.title} data-title aria-hidden="true">
        {facadeSlides.map((s) => (
          <span key={s.buildingId}>{s.name}</span>
        ))}
      </div>
      <div className={styles.copy}>{children}</div>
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
