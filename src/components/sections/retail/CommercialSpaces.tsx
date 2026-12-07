"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent } from "react";
import { ArrowIcon } from "@/components/ui/ArrowIcon";
import type { CommercialPhoto, CommercialSpace } from "@/lib/types";
import { formatSf } from "./formatSf";
import styles from "./Commercial.module.css";

type PhotoSelection = { title: string; photos: CommercialPhoto[]; index: number };

export function CommercialSpaces({ spaces, labels }: {
  spaces: CommercialSpace[];
  labels: Record<CommercialSpace["status"], string>;
}) {
  const lightbox = useRef<HTMLDialogElement>(null);
  const closePhoto = useRef<HTMLButtonElement>(null);
  const photoTrigger = useRef<HTMLButtonElement | null>(null);
  const [selected, setSelected] = useState<PhotoSelection | null>(null);
  const photo = selected?.photos[selected.index];
  const available = spaces.filter(({ status }) => status === "available").length;
  const leased = spaces.filter(({ status }) => status === "leased").length;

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

  return (
    <section className={styles.spaces} aria-labelledby="commercial-spaces-title">
      <header className={styles.spacesHeader}>
        <h3 id="commercial-spaces-title">Spaces in <em>this building</em></h3>
        <p>{spaces.length} {spaces.length === 1 ? "space" : "spaces"}{available ? ` · ${available} available` : ""}{leased ? ` · ${leased} leased` : ""}</p>
      </header>
      <ul className={styles.spaceCards}>
        {spaces.map((space, index) => (
          <li key={space.name} className={styles.spaceCard} style={{ "--delay": `${220 + index * 70}ms` } as CSSProperties}>
            <span className={styles.statusPill} data-status={space.status}>{labels[space.status]}</span>
            <h4>{space.name}</h4>
            <p className={styles.spaceSize} data-text={space.sf === null || undefined}>
              {formatSf({ value: space.sf, approx: space.sfApprox, note: space.sfNote })}
              {space.sf !== null && <small>SF</small>}
            </p>
            <p className={styles.spaceUse}>{space.use}</p>
            <dl>
              <dt>Where</dt><dd>{space.where}</dd>
              {space.terms && <><dt>{space.status === "leased" ? "Lease" : "Terms"}</dt><dd>{space.terms}</dd></>}
            </dl>
            {space.photos && (
              <div className={styles.tenantPhotos}>
                {space.photos.map((item, photoIndex, photos) => (
                  <button
                    key={item.src}
                    type="button"
                    aria-label={`View photo: ${space.name}, ${item.caption}`}
                    aria-haspopup="dialog"
                    onClick={(event) => viewPhoto(event.currentTarget, { title: space.name, photos, index: photoIndex })}
                  >
                    <Image src={item.src} alt={item.alt} fill sizes="(max-width: 600px) 45vw, (max-width: 1100px) 23vw, 210px" />
                  </button>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>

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
              <button type="button" className={`${styles.navArrow} ${styles.reverse}`} onClick={() => stepPhoto(-1)} aria-label="Previous photo"><ArrowIcon /></button>
              <span>{selected.title} · {photo.caption}</span>
              <button type="button" className={styles.navArrow} onClick={() => stepPhoto(1)} aria-label="Next photo"><ArrowIcon /></button>
            </figcaption>
          </figure>
        )}
      </dialog>
    </section>
  );
}
