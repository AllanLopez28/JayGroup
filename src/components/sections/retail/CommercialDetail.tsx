import Image from "next/image";
import type { CSSProperties } from "react";
import { Button } from "@/components/ui/Button";
import { Eyebrow } from "@/components/ui/Eyebrow";
import { getCommercialNavigation, spaceStatusLabel } from "@/lib/data/retail";
import { siteConfig } from "@/lib/data/site";
import type { CommercialBuilding } from "@/lib/types";
import { CommercialDetailNav } from "./CommercialDetailNav";
import { CommercialSpaces } from "./CommercialSpaces";
import { formatSf } from "./formatSf";
import styles from "./Commercial.module.css";

function AreaFact({ label, area }: { label: string; area: CommercialBuilding["availableSf"] }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd data-text={area.value === null || undefined}>
        {formatSf(area)}{area.value !== null && <small>SF</small>}
      </dd>
    </div>
  );
}

export function CommercialDetail({ building, overlay = false }: { building: CommercialBuilding; overlay?: boolean }) {
  // TODO(client): retail leasing contact
  const inquiry = `${siteConfig.contact.emailHref}?subject=${encodeURIComponent(`Commercial space inquiry · ${building.name}`)}`;
  const singlePhoto = building.gallery.length === 1;
  const Title = overlay ? "h2" : "h1";

  return (
    <article className={`${styles.surface} ${overlay ? "" : styles.fullPage}`}>
      <CommercialDetailNav overlay={overlay} {...getCommercialNavigation(building.slug)} />
      <div className={styles.detailBody} key={building.slug}>
        <div className={styles.detailGrid}>
          <div className={styles.detailText}>
            <Eyebrow className={styles.kicker}>Retail &amp; Commercial · {building.neighborhood}</Eyebrow>
            <Title className={styles.detailTitle} id="commercial-detail-title">
              {building.titleLead} <em>{building.titleAccent}</em>
            </Title>
            <p className={styles.address}>{building.address}</p>
            <p className={styles.description}>{building.description}</p>
            <dl className={styles.facts}>
              <AreaFact label="Available now" area={building.availableSf} />
              <AreaFact label="Leased" area={building.leasedSf} />
              <div>
                <dt>{building.developmentNote ? "Development" : "Residences above"}</dt>
                {building.developmentNote ? <dd data-text>{building.developmentNote}</dd> : (
                  <dd>{building.homes}<small>HOMES</small>{building.stories && <span>{building.stories} stories</span>}</dd>
                )}
              </div>
            </dl>
            {building.transit && (
              <p className={styles.transit}>
                <svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <circle cx="8" cy="7" r="2.2" />
                  <path d="M8 15s5-4.6 5-8.2A5 5 0 0 0 3 6.8C3 10.4 8 15 8 15z" />
                </svg>
                {building.transit}
              </p>
            )}
            <div className={styles.actions}>
              <Button className={styles.inquire} href={inquiry} withArrow>Inquire about space</Button>
              {building.website && (
                <a href={building.website} target="_blank" rel="noopener" className={styles.website}>
                  Building website
                </a>
              )}
            </div>
          </div>
          <div className={styles.mosaic} data-single={singlePhoto || undefined}>
            {building.gallery.map((photo, index) => (
              <figure key={photo.src} className={styles.tile} style={{ "--delay": `${80 * index}ms` } as CSSProperties}>
                <Image
                  src={photo.src}
                  alt={photo.alt}
                  fill
                  preload={!overlay}
                  sizes={singlePhoto ? "(max-width: 860px) 90vw, (max-width: 1440px) 50vw, 690px" : "(max-width: 860px) 45vw, (max-width: 1440px) 25vw, 345px"}
                />
                <figcaption>{photo.caption}</figcaption>
              </figure>
            ))}
          </div>
        </div>
        <CommercialSpaces spaces={building.spaces} labels={spaceStatusLabel} />
      </div>
    </article>
  );
}
