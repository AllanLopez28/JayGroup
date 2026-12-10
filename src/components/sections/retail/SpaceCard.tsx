import Image from "next/image";
import Link from "next/link";
import { ArrowIcon } from "@/components/ui/ArrowIcon";
import { commercialSpaceHref, spaceCardPhoto, spaceStatusLabel } from "@/lib/data/retail";
import type { CommercialBuilding, CommercialSpace } from "@/lib/types";
import { formatSf } from "./formatSf";
import styles from "./Commercial.module.css";

export function SpaceCard({ building, space }: { building: CommercialBuilding; space: CommercialSpace }) {
  const photo = spaceCardPhoto(building, space);
  const caption = space.cardPhoto || space.photos?.length
    ? space.name
    : `${building.name} · ${photo.caption.toLowerCase()}`;
  const note = [space.where, space.terms].filter(Boolean).join(" · ");

  return (
    <article className={styles.card} aria-labelledby={`space-${building.slug}-${space.slug}`}>
      <figure className={styles.cardPhoto} style={photo.contain ? { background: photo.contain.background } : undefined}>
        <Image
          src={photo.src}
          alt={photo.alt}
          fill
          sizes="(max-width: 640px) 84vw, (max-width: 1000px) 340px, 360px"
          style={photo.contain ? { objectFit: "contain", padding: "16px 16px 48px" } : space.cardPhotoPosition ? { objectPosition: space.cardPhotoPosition } : undefined}
        />
        <figcaption>{caption}</figcaption>
      </figure>
      <div className={styles.cardCopy}>
        <span className={styles.statusPill} data-status={space.status}>{spaceStatusLabel[space.status]}</span>
        <h3 id={`space-${building.slug}-${space.slug}`}>{space.name}</h3>
        <p className={styles.cardUse}>{space.use}</p>
        <p className={styles.cardSize} data-text={space.sf === null || undefined}>
          {formatSf({ value: space.sf, approx: space.sfApprox, note: space.sfNote })}
          {space.sf !== null && <small>SF</small>}
        </p>
        <p className={styles.cardNote}>{note}</p>
        <Link
          href={commercialSpaceHref(building, space)}
          scroll={false}
          className={styles.cardLink}
          data-commercial-origin
          aria-label={`Full details: ${space.name}`}
        >
          Full details <ArrowIcon className={styles.icon} />
        </Link>
      </div>
    </article>
  );
}
