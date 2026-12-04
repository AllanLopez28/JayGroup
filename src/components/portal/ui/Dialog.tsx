"use client";

import { useEffect, useRef } from "react";
import type { ReactNode } from "react";

export interface PortalDialogProps {
  open: boolean;
  labelledBy: string;
  describedBy?: string;
  className?: string;
  preventClose?: boolean;
  onClose: () => void;
  children: ReactNode;
}

export function Dialog({
  open,
  labelledBy,
  describedBy,
  className = "rp-dialog",
  preventClose = false,
  onClose,
  children,
}: PortalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    if (open) {
      returnFocusRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      if (!dialog.open) {
        dialog.showModal();
      }
      document.body.style.overflow = "hidden";
    } else if (dialog.open) {
      dialog.close();
      document.body.style.overflow = "";
      returnFocusRef.current?.focus();
      returnFocusRef.current = null;
    }

    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      className={className}
      onCancel={(event) => {
        event.preventDefault();
        if (!preventClose) {
          onClose();
        }
      }}
      onClick={(event) => {
        if (preventClose || event.target !== dialogRef.current) {
          return;
        }
        const rect = dialogRef.current.getBoundingClientRect();
        const outside =
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom;
        if (outside) {
          onClose();
        }
      }}
    >
      {open ? children : null}
    </dialog>
  );
}
