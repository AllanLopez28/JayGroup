"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { ArrowIcon } from "@/components/ui/ArrowIcon";
import styles from "./Commercial.module.css";

export function CommercialDetailNav({ overlay, position, total, previous, next }: {
  overlay: boolean;
  position: number;
  total: number;
  previous: string;
  next: string;
}) {
  const router = useRouter();
  const navRef = useRef<HTMLElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = navRef.current?.closest("dialog");
    if (overlay && dialog?.open) {
      dialog.scrollTop = 0;
      backRef.current?.focus({ preventScroll: true });
    }

    function handleKey(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
          document.querySelector("[data-commercial-lightbox][open]") ||
          (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;

      event.preventDefault();
      router.replace(event.key === "ArrowLeft" ? previous : next, { scroll: !overlay });
    }

    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [next, overlay, previous, router]);

  return (
    <nav className={styles.detailNav} aria-label="Commercial buildings" ref={navRef}>
      {overlay ? (
        <button type="button" className={styles.back} ref={backRef} data-commercial-back onClick={() => router.back()}>
          <ArrowIcon /><span>All spaces</span>
        </button>
      ) : (
        <Link className={styles.back} href="/#retail"><ArrowIcon /><span>All spaces</span></Link>
      )}
      <span className={styles.position} aria-hidden="true">
        <b>{String(position).padStart(2, "0")}</b> / {String(total).padStart(2, "0")}
      </span>
      <Link replace href={previous} scroll={!overlay} className={`${styles.navArrow} ${styles.reverse}`} aria-label="Previous building">
        <ArrowIcon />
      </Link>
      <Link replace href={next} scroll={!overlay} className={styles.navArrow} aria-label="Next building">
        <ArrowIcon />
      </Link>
    </nav>
  );
}
