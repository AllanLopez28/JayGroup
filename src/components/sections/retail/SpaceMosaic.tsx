"use client";

import Image from "next/image";
import type { CSSProperties } from "react";
import type { CommercialPhoto } from "@/lib/types";
import { useCommercialPhotoViewer } from "./useCommercialPhotoViewer";
import styles from "./Commercial.module.css";

export function SpaceMosaic({ photos, title, preload, position }: {
  photos: CommercialPhoto[];
  /** object-position for a single photo */
  position?: string;
  title: string;
  preload: boolean;
}) {
  const { viewPhoto, dialog } = useCommercialPhotoViewer();
  const count = Math.min(photos.length, 3);

  return (
    <>
      <div className={styles.mosaic} data-count={count}>
        {photos.slice(0, 3).map((photo, index) => (
          <button
            key={photo.src}
            type="button"
            aria-haspopup="dialog"
            aria-label={`View photo: ${photo.caption}`}
            className={styles.tile}
            style={{ "--order": index, ...(photo.contain && { background: photo.contain.background }) } as CSSProperties}
            onClick={(event) => viewPhoto(event.currentTarget, { title, photos, index })}
          >
            <Image
              src={photo.src}
              alt={photo.alt}
              fill
              preload={preload && index === 0}
              style={photo.contain ? { objectFit: "contain", padding: "16px 16px 48px" } : count === 1 && position ? { objectPosition: position } : undefined}
              sizes={count === 1 ? "(max-width: 860px) 90vw, 50vw" : "(max-width: 860px) 45vw, 25vw"}
            />
            <span className={styles.tileCaption}>{photo.caption}</span>
          </button>
        ))}
      </div>
      {dialog}
    </>
  );
}
