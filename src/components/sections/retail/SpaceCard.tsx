import Image from "next/image";
import Link from "next/link";
import { ArrowIcon } from "@/components/ui/ArrowIcon";
import { commercialSpaceHref, spaceCardPhoto, spaceStatusLabel } from "@/lib/data/retail";
import type { CommercialBuilding, CommercialSpace } from "@/lib/types";
import { formatSf } from "./formatSf";
import styles from "./Commercial.module.css";

/** Large photo with the space's name, use, status and size below. The whole card opens the detail. */
export function SpaceCard({ building, space }: { building: CommercialBuilding; space: CommercialSpace }) {
  const photo = spaceCardPhoto(building, space);
  const reference = space.sf === null && space.cardSizeReference
    ? building.spaces.find((candidate) => candidate.slug === space.cardSizeReference && candidate.sf !== null)
    : undefined;
  const size = reference ?? space;
  // One or two cards share the row on wide screens; three or more take a third each.
  const wide = building.spaces.length < 3 ? "50vw" : "34vw";

  return (
    <article className={styles.card}>
      <Link
        href={commercialSpaceHref(building, space)}
        scroll={false}
        className={styles.cardLink}
        data-commercial-origin
        aria-label={`Full details: ${space.name}`}
      >
        <figure
          className={styles.cardPhoto}
          data-contain={Boolean(photo.contain) || undefined}
          style={photo.contain ? { background: photo.contain.background } : undefined}
        >
          <Image
            src={photo.src}
            alt={photo.alt}
            fill
            quality={85}
            sizes={`(max-width: 700px) 120vw, (max-width: 1000px) 70vw, ${wide}`}
            style={!photo.contain && space.cardPhotoPosition ? { objectPosition: space.cardPhotoPosition } : undefined}
          />
        </figure>
        <h3>{space.name}</h3>
        <p className={styles.cardUse}>{space.use} · {spaceStatusLabel[space.status]}</p>
        <p className={styles.cardSize}>
          <span>
            {reference && "Reference: "}
            {formatSf({ value: size.sf, approx: size.sfApprox, note: size.sfNote })}
            {size.sf !== null && " SF"}
            {reference && ` · ${reference.name}`}
          </span>
          <ArrowIcon className={styles.icon} />
        </p>
      </Link>
    </article>
  );
}
