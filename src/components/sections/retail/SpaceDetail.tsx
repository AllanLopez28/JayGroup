import Image from "next/image";
import Link from "next/link";
import { ArrowIcon } from "@/components/ui/ArrowIcon";
import {
  commercialSpaceHref,
  describeSpace,
  getCommercialNavigation,
  spaceCardPhoto,
  spaceFacts,
  spaceMosaicPhotos,
  spaceStatusLabel,
} from "@/lib/data/retail";
import { siteConfig } from "@/lib/data/site";
import type { CommercialBuilding, CommercialSpace } from "@/lib/types";
import { CommercialDetailNav } from "./CommercialDetailNav";
import { formatSf } from "./formatSf";
import { PinIcon } from "./PinIcon";
import { SpaceMosaic } from "./SpaceMosaic";
import styles from "./Commercial.module.css";

function inquiry(building: CommercialBuilding, space: CommercialSpace) {
  // TODO(client): retail leasing contact
  const subject = space.status === "leased"
    ? `Commercial space inquiry · ${building.name}`
    : `Space inquiry · ${space.name} · ${building.name}`;
  const label = space.status === "leased"
    ? "Ask about other spaces"
    : space.status === "development" ? "Get updates" : "Inquire about this space";
  return { href: `${siteConfig.contact.emailHref}?subject=${encodeURIComponent(subject)}`, label };
}

export function SpaceDetail({ building, space, overlay = false }: {
  building: CommercialBuilding;
  space: CommercialSpace;
  overlay?: boolean;
}) {
  const Title = overlay ? "h2" : "h1";
  const action = inquiry(building, space);
  const others = building.spaces.filter((item) => item !== space);

  return (
    <article className={`${styles.surface} ${overlay ? "" : styles.fullPage}`}>
      <CommercialDetailNav
        overlay={overlay}
        buildingName={building.name}
        backHref={`/commercial#${building.slug}`}
        {...getCommercialNavigation(building, space)}
      />
      <div className={styles.detailBody} key={`${building.slug}/${space.slug}`}>
        <div className={styles.detailGrid}>
          <div className={styles.detailText}>
            <p className={styles.kicker}>Retail &amp; Commercial · {building.name}</p>
            <p className={styles.detailStatus}>
              <span className={styles.statusPill} data-status={space.status}>{spaceStatusLabel[space.status]} · {space.use}</span>
            </p>
            <Title className={styles.detailTitle} id="commercial-detail-title">
              {space.titleLead} <em>{space.titleAccent}</em>
            </Title>
            <p className={styles.address}>{building.address}</p>
            <p className={styles.description}>{describeSpace(space, building)}</p>
            <dl className={styles.facts}>
              {spaceFacts(space).map((fact) => (
                <div key={fact.label}>
                  <dt>{fact.label}</dt>
                  <dd data-text={!fact.unit || undefined}>{fact.value}{fact.unit && <small>{fact.unit}</small>}</dd>
                </div>
              ))}
            </dl>
            {building.transit && <p className={styles.transit}><PinIcon />{building.transit}</p>}
            <div className={styles.actions}>
              <a className={styles.primaryAction} href={action.href}>{action.label} <ArrowIcon className={styles.icon} /></a>
              {building.website && (
                <a className={styles.secondaryAction} href={building.website} target="_blank" rel="noopener">Building website</a>
              )}
            </div>
          </div>
          <SpaceMosaic photos={spaceMosaicPhotos(building, space)} title={space.name} preload={!overlay} position={space.photos?.length ? undefined : space.cardPhotoPosition} />
        </div>
        {others.length > 0 && (
          <section className={styles.more} aria-labelledby="commercial-more-title">
            <header className={styles.moreHeader}>
              <h3 id="commercial-more-title">More spaces at <em>{building.name}</em></h3>
              <p>{building.spaces.length} spaces in this building</p>
            </header>
            <ul className={styles.minis}>
              {others.map((item) => {
                const photo = spaceCardPhoto(building, item);
                return (
                  <li key={item.slug}>
                    <Link replace href={commercialSpaceHref(building, item)} scroll={!overlay} className={styles.mini}>
                      <span className={styles.miniPhoto}>
                        <Image src={photo.src} alt="" fill sizes="96px" style={item.cardPhotoPosition ? { objectPosition: item.cardPhotoPosition } : undefined} />
                      </span>
                      <span>
                        <span className={styles.statusPill} data-status={item.status}>{spaceStatusLabel[item.status]}</span>
                        <strong>{item.name}</strong>
                        <small>{item.use}{item.sf !== null && ` · ${formatSf({ value: item.sf, approx: item.sfApprox })} SF`}</small>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </article>
  );
}
