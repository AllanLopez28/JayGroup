import Image from "next/image";
import Link from "next/link";
import { ArrowIcon } from "@/components/ui/ArrowIcon";
import { getRetailTotals, retailBanner } from "@/lib/data/retail";
import { InView } from "./InView";
import styles from "./Commercial.module.css";

export function RetailBanner() {
  const totals = getRetailTotals();
  const { image, caption, body, ctaLabel } = retailBanner;

  return (
    <section id="retail" aria-labelledby="retail-heading" className={`${styles.section} ${styles.bannerSection}`}>
      <InView className={styles.banner} rootMargin="0px 0px -15% 0px">
        <div className={styles.bannerMedia}>
          <Image
            src={image.src}
            alt={image.alt}
            fill
            sizes="(max-width: 700px) 220vw, 100vw"
            style={{ objectPosition: image.position }}
          />
        </div>
        <div className={styles.bannerCopy}>
          <p className={`${styles.kicker} ${styles.bannerItem}`}>Retail &amp; Commercial</p>
          <h2 id="retail-heading" className={`${styles.bannerTitle} ${styles.bannerItem}`}>
            <span>Commercial <em>space</em></span>{" "}
            <span><em>in</em> BROOKLYN</span>{" "}
            <span><em>and</em> MANHATTAN.</span>
          </h2>
          <div className={`${styles.bannerBody} ${styles.bannerItem}`}>
            {body.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
          </div>
          <dl className={`${styles.bannerStats} ${styles.bannerItem}`}>
            <div><dt>Spaces</dt><dd>{totals.spaces}</dd></div>
            <div><dt>Buildings</dt><dd>{totals.buildings}</dd></div>
            <div><dt>Available now</dt><dd>{totals.available}</dd></div>
          </dl>
          <Link href="/commercial" className={`${styles.bannerLink} ${styles.bannerItem}`}>
            {ctaLabel} <ArrowIcon className={styles.icon} />
          </Link>
        </div>
        <span className={styles.bannerCaption} aria-hidden="true">{caption}</span>
      </InView>
    </section>
  );
}
