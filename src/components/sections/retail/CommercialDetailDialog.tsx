"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import styles from "./Commercial.module.css";

export function CommercialDetailDialog({ children }: { children: ReactNode }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const router = useRouter();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const focusedRow = document.activeElement?.closest<HTMLAnchorElement>("[data-commercial-row]");
    const origin = [...document.querySelectorAll<HTMLAnchorElement>("[data-commercial-row]")].find(
      (link) => new URL(link.href).pathname === window.location.pathname,
    ) ?? focusedRow;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.showModal();
    dialog.querySelector<HTMLButtonElement>("[data-commercial-back]")?.focus({ preventScroll: true });

    return () => {
      document.body.style.overflow = previousOverflow;
      dialog.close();
      requestAnimationFrame(() => {
        if (!dialog.isConnected && origin?.isConnected) origin.focus({ preventScroll: true });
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
