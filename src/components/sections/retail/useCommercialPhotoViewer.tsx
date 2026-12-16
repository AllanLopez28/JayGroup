"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { ArrowIcon } from "@/components/ui/ArrowIcon";
import type { CommercialPhoto } from "@/lib/types";
import styles from "./Commercial.module.css";

type PhotoSelection = { title: string; photos: CommercialPhoto[]; index: number };

export function useCommercialPhotoViewer() {
  const lightbox = useRef<HTMLDialogElement>(null);
  const closePhoto = useRef<HTMLButtonElement>(null);
  const photoTrigger = useRef<HTMLButtonElement | null>(null);
  const [selected, setSelected] = useState<PhotoSelection | null>(null);
  const photo = selected?.photos[selected.index];

  function viewPhoto(trigger: HTMLButtonElement, selection: PhotoSelection) {
    photoTrigger.current = trigger;
    setSelected(selection);
    lightbox.current?.showModal();
    closePhoto.current?.focus();
  }

  function stepPhoto(direction: number) {
    setSelected((current) => current && {
      ...current,
      index: (current.index + direction + current.photos.length) % current.photos.length,
    });
  }

  function handlePhotoKey(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      event.stopPropagation();
      stepPhoto(event.key === "ArrowLeft" ? -1 : 1);
    }
  }

  return {
    viewPhoto,
    dialog: (
      <dialog
        ref={lightbox}
        className={`${styles.lightbox} ${styles.surface}`}
        aria-label="Photo"
        data-commercial-lightbox
        onCancel={(event) => event.stopPropagation()}
        onKeyDown={handlePhotoKey}
        onClick={(event) => {
          if (event.target === event.currentTarget) lightbox.current?.close();
        }}
        onClose={() => {
          setSelected(null);
          photoTrigger.current?.focus({ preventScroll: true });
        }}
      >
        <button ref={closePhoto} type="button" className={styles.closePhoto} onClick={() => lightbox.current?.close()} aria-label="Close photo">×</button>
        {photo && selected && (
          <figure className={styles.lightboxFigure}>
            <div className={styles.lightboxImage}>
              <Image key={photo.src} src={photo.src} alt={photo.alt} fill sizes="(max-width: 860px) 90vw, 1000px" />
            </div>
            <figcaption className={styles.photoControls} aria-live="polite">
              {selected.photos.length > 1 && <button type="button" className={`${styles.navArrow} ${styles.reverse}`} onClick={() => stepPhoto(-1)} aria-label="Previous photo"><ArrowIcon /></button>}
              <span className="sr-only">{selected.title} · {photo.caption}</span>
              {selected.photos.length > 1 && <button type="button" className={styles.navArrow} onClick={() => stepPhoto(1)} aria-label="Next photo"><ArrowIcon /></button>}
            </figcaption>
          </figure>
        )}
      </dialog>
    ),
  };
}
