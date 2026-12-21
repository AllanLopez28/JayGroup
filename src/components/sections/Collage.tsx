import Image from "next/image";
import { collageColumns, type CollageColumn, type CollagePhoto } from "@/lib/data/collage";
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

function Tile({ photo, sizes, decorative }: { photo: CollagePhoto; sizes: string; decorative: boolean }) {
  return (
    <div className={styles.tile}>
      <Image
        src={photo.src}
        alt={decorative ? "" : photo.alt}
        fill
        sizes={sizes}
        quality={85}
        style={photo.position ? { objectPosition: photo.position } : undefined}
      />
    </div>
  );
}

function Column({ column, decorative }: { column: CollageColumn; decorative: boolean }) {
  if (column.kind === "stack") {
    return (
      <div className={styles.stack} data-short={column.short}>
        {column.photos.map((photo, i) => {
          const isShort = (i === 0) === (column.short === "top");
          return <Tile key={photo.src} photo={photo} sizes={sizesFor(photo, NARROW, isShort ? 1 / 3 : 2 / 3)} decorative={decorative} />;
        })}
      </div>
    );
  }
  return (
    <div className={column.kind === "feature" ? styles.feature : styles.tall}>
      <Tile photo={column.photo} sizes={sizesFor(column.photo, column.kind === "feature" ? FEATURE : NARROW, 1)} decorative={decorative} />
    </div>
  );
}

/** Photo strip of homes and amenities that drifts slowly sideways (static with reduced motion). */
export function Collage() {
  return (
    <section className={styles.section} aria-label="Homes and amenities">
      <div className={styles.viewport}>
        <div className={styles.track}>
          {/* The set is drawn twice so the loop is seamless; the copy is hidden from assistive tech */}
          {[false, true].map((copy) => (
            <div key={String(copy)} className={styles.set} aria-hidden={copy || undefined}>
              {collageColumns.map((column, i) => (
                <Column key={i} column={column} decorative={copy} />
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
