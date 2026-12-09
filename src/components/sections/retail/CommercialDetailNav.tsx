"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { ArrowIcon } from "@/components/ui/ArrowIcon";
import styles from "./Commercial.module.css";

export function CommercialDetailNav({ overlay, position, total, previous, next, buildingName, backHref }: {
  overlay: boolean;
  position: number;
  total: number;
  previous: string;
  next: string;
  buildingName: string;
  backHref: string;
}) {
  const router = useRouter();
  const navRef = useRef<HTMLElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);

  // On every space: back to the top of the overlay, focus on "All spaces".
  useEffect(() => {
    const dialog = navRef.current?.closest("dialog");
    if (overlay && dialog?.open) {
      dialog.scrollTop = 0;
      backRef.current?.focus({ preventScroll: true });
    }
  }, [overlay, previous, next]);

  // ← → walk every space, as the arrows do.
  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      if (document.querySelector("[data-commercial-lightbox][open]")) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      event.preventDefault();
      router.replace(event.key === "ArrowLeft" ? previous : next, { scroll: !overlay });
    }

    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [next, overlay, previous, router]);

  return (
    <nav className={styles.detailNav} aria-label="Commercial spaces" ref={navRef}>
      {overlay ? (
        <button type="button" className={styles.back} ref={backRef} data-commercial-back onClick={() => router.back()}>
          <ArrowIcon className={styles.icon} /><span>All spaces</span>
        </button>
      ) : (
        <Link className={styles.back} href={backHref}><ArrowIcon className={styles.icon} /><span>All spaces</span></Link>
      )}
      <span className={styles.position} aria-hidden="true">
        <span className={styles.positionBuilding}>{buildingName} · </span><b>{position}</b> of {total}
      </span>
      <Link replace href={previous} scroll={!overlay} className={`${styles.navArrow} ${styles.reverse}`} aria-label="Previous space">
        <ArrowIcon className={styles.icon} />
      </Link>
      <Link replace href={next} scroll={!overlay} className={styles.navArrow} aria-label="Next space">
        <ArrowIcon className={styles.icon} />
      </Link>
    </nav>
  );
}
