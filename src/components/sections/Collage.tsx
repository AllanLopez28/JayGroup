import type { CSSProperties } from "react";
import Image from "next/image";
import { collageColumns, type CollageColumn, type CollagePhoto } from "@/lib/data/collage";
import { InView } from "./retail/InView";
import styles from "./collage/Collage.module.css";

// Must match Collage.module.css: strip height --h = clamp(340px, 32vw, 620px),
// column widths 0.56h (narrow) / 0.84h (feature), stacks split 1/3 + 2/3 of the height.
const H_MIN = 340, H_VW = 32, H_MAX = 620;
const NARROW = 0.56, FEATURE = 0.84;

/** object-fit: cover crops, so a tile needs the photo at whichever is larger: tile width,
 *  or tile height x photo aspect. Sizing by width alone made tall tiles upscale ~2.4x. */
function sizesFor(photo: CollagePhoto, widthFactor: number, heightFactor: number) {
  const k = Math.max(widthFactor, heightFactor * (photo.width / photo.height));
  return [
    `(max-width: ${Math.floor(H_MIN / (H_VW / 100))}px) ${Math.ceil(H_MIN * k)}px`,
    `(min-width: ${Math.ceil(H_MAX / (H_VW / 100))}px) ${Math.ceil(H_MAX * k)}px`,
    `${(H_VW * k).toFixed(1)}vw`,
  ].join(", ");
}

function Tile({ photo, sizes, order }: { photo: CollagePhoto; sizes: string; order: number }) {
  return (
    <div className={styles.tile} style={{ "--i": order } as CSSProperties}>
      <Image
        src={photo.src}
        alt={photo.alt}
        fill
        sizes={sizes}
        quality={85}
        style={photo.position ? { objectPosition: photo.position } : undefined}
      />
    </div>
  );
}

function Column({ column, index }: { column: CollageColumn; index: number }) {
  // Odd and even columns drift in opposite directions while the page scrolls
  const drift = index % 2 ? styles.up : styles.down;
  if (column.kind === "stack") {
    return (
      <div className={`${styles.stack} ${drift}`} data-short={column.short}>
        {column.photos.map((photo, i) => {
          const isShort = (i === 0) === (column.short === "top");
          return <Tile key={photo.src} photo={photo} order={index + i * 0.5} sizes={sizesFor(photo, NARROW, isShort ? 1 / 3 : 2 / 3)} />;
        })}
      </div>
    );
  }
  return (
    <div className={`${column.kind === "feature" ? styles.feature : styles.tall} ${drift}`}>
      <Tile photo={column.photo} order={index} sizes={sizesFor(column.photo, column.kind === "feature" ? FEATURE : NARROW, 1)} />
    </div>
  );
}

/** Edge-to-edge photo strip of homes and amenities. Tiles unveil column by column when the
 *  strip scrolls into view, then the columns drift apart with the scroll (static with reduced motion). */
export function Collage() {
  return (
    <InView as="section" className={styles.section} aria-label="Homes and amenities" rootMargin="0px 0px -20% 0px">
      <div className={styles.strip}>
        {collageColumns.map((column, i) => (
          <Column key={i} column={column} index={i} />
        ))}
      </div>
    </InView>
  );
}
