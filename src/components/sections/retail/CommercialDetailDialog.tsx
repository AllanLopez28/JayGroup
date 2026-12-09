"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import styles from "./Commercial.module.css";

/** Card link ("Full details") for a space path, if it is on the page. */
function originFor(pathname: string) {
  return [...document.querySelectorAll<HTMLAnchorElement>("[data-commercial-origin]")]
    .find((link) => new URL(link.href).pathname === pathname);
}

export function CommercialDetailDialog({ children }: { children: ReactNode }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const pathname = usePathname();
  const current = useRef(pathname);

  useEffect(() => {
    current.current = pathname;
  }, [pathname]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = "hidden";
    dialog.showModal();
    dialog.querySelector<HTMLButtonElement>("[data-commercial-back]")?.focus({ preventScroll: true });

    return () => {
      const lastSpace = current.current;
      root.style.overflow = previousOverflow;
      dialog.close();
      // Back on the list: focus the card of the last space shown (it may differ from the one opened).
      requestAnimationFrame(() => {
        const origin = originFor(lastSpace) ?? opener;
        if (!origin?.isConnected || origin.closest("[hidden]")) return;
        const slide = origin.closest("li");
        const track = slide?.parentElement;
        if (slide && track) track.scrollLeft += slide.getBoundingClientRect().left - track.getBoundingClientRect().left;
        origin.focus({ preventScroll: true });
        origin.closest("article")?.parentElement?.closest("article")?.scrollIntoView({ block: "nearest" });
      });
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className={`${styles.dialog} ${styles.surface}`}
      aria-labelledby="commercial-detail-title"
      onCancel={(event) => {
        event.preventDefault();
        router.back();
      }}
    >
      {children}
    </dialog>
  );
}
