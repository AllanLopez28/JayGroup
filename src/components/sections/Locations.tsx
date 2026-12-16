"use client";

import Image from "next/image";
import { locations } from "@/lib/data/locations";
import { lastStop } from "./locations/camera";
import { LocationMap } from "./locations/LocationMap";
import styles from "./locations/Locations.module.css";
import { useLocationJourney } from "./locations/useLocationJourney";
import { PrimeIcon } from "@/components/ui/PrimeIcon";

const total = locations.length;
const numbered = (stop: number) => String(stop).padStart(2, "0");
// Overview facts fill the same row a building shows, so the panel keeps one height and the arrows sit right under the text.
const portfolioFacts = [
  { label: "Buildings", value: total },
  { label: "Manhattan", value: locations.filter(({ borough }) => borough === "Manhattan").length },
  { label: "Brooklyn", value: locations.filter(({ borough }) => borough === "Brooklyn").length },
  { label: "Homes", value: locations.reduce((sum, { units }) => sum + (units ?? 0), 0).toLocaleString("en-US") },
];
const overviewBuilding = locations.find(({ id }) => id === "the-fleet") ?? locations[0];

function picturedBuilding(stop: number) {
  if (stop === 0) return overviewBuilding;
  return locations[stop === lastStop ? 0 : stop - 1];
}

function LocationDetails({ stop, visible }: { stop: number; visible: boolean }) {
  const active = locations[stop - 1];
  const overview = stop === 0;
  const facts = active ? [
    { label: "Units", value: active.units, suffix: " units" },
    { label: "Stories", value: active.stories, suffix: " stories" },
    { label: "Status", value: active.status },
    { label: "Opening", value: active.opening },
    { label: "Type", value: active.category },
  ].filter(({ value }) => value !== undefined) : portfolioFacts;

  return (
    <div className={`${styles.meta} ${visible && !overview ? styles.metaIn : ""}`} aria-hidden={!visible || undefined}>
      <p className={styles.nk}>
        {active ? <><b>{numbered(stop)}</b> / {total} · {active.neighborhood}</> :
          overview ? "Manhattan and Brooklyn" : "Inwood to Flatbush"}
      </p>
      <h3 className={styles.nn} data-overview={overview || undefined}>{active?.name ?? (overview ? `${total} buildings` : "The full portfolio")}</h3>
      <p className={styles.na}>
        {active?.address ?? (overview
          ? "Select a building on the map, use the arrows or swipe to explore."
          : `All ${total} buildings on one map.`)}
      </p>
      {facts.length > 0 && (
        <dl className={styles.nf}>
          {facts.map(({ label, value, suffix }: { label: string; value: string | number | undefined; suffix?: string }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}{suffix && <span className={styles.sfx} aria-hidden="true">{suffix}</span>}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

function Arrow({ left = false }: { left?: boolean }) {
  return (
    <PrimeIcon icon={left ? "arrow-left" : "arrow-right"} />
  );
}

export function Locations() {
  const { sectionRef, selection, goTo, stepBy, onTouchStart, onTouchEnd, onTouchCancel } = useLocationJourney();
  const stop = selection.current;
  const overview = stop === 0;
  const photo = picturedBuilding(stop);
  const previousPhoto = picturedBuilding(selection.previous);

  return (
    <section
      className={styles.locs}
      id="locations"
      aria-labelledby="locations-title"
      ref={sectionRef}
    >
      <div
        className={styles.journey}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchCancel}
      >
        <header className={styles.head}>
          <p className={styles.kicker}>Locations</p>
          <h2 className={styles.title} id="locations-title">Across <em>New York</em></h2>
          <p className={styles.lede}>Our buildings, from Inwood in Upper Manhattan to Flatbush in Brooklyn.</p>
        </header>

        <LocationMap stop={stop} goTo={goTo} />

        <article className={styles.now} aria-live="polite" aria-atomic="true">
          <div className={styles.media}>
            {previousPhoto !== photo && <Image key={previousPhoto.image} src={previousPhoto.image} alt="" fill unoptimized />}
            <Image
              key={photo.image}
              className={previousPhoto !== photo ? styles.photoIn : undefined}
              src={photo.image}
              alt={photo.name}
              fill
              loading={overview ? "lazy" : "eager"}
              unoptimized
              ref={(image) => {
                if (image?.complete && image.naturalWidth) image.dataset.loaded = "true";
              }}
              onLoad={(event) => { event.currentTarget.dataset.loaded = "true"; }}
            />
          </div>
          <div className={styles.details}>
            {Array.from({ length: lastStop + 1 }, (_, index) => (
              <LocationDetails key={index} stop={index} visible={index === stop} />
            ))}
          </div>
        </article>

        <nav
          className={styles.ctrl}
          aria-label="Buildings"
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
              event.preventDefault();
              stepBy(event.key === "ArrowLeft" ? -1 : 1);
            }
          }}
        >
          <button className={styles.arw} type="button" aria-label="Previous building" disabled={overview} onClick={() => stepBy(-1)}>
            <Arrow left />
          </button>
          <span className={styles.count} aria-hidden="true"><b>{numbered(Math.min(stop, total))}</b> / {total}</span>
          <ol className={styles.rail} aria-hidden="true">
            {locations.map(({ id }, index) => (
              <li
                key={id}
                data-active={index === stop - 1 || undefined}
                data-visited={index < stop - 1 || undefined}
              />
            ))}
          </ol>
          <button className={styles.arw} type="button" aria-label="Next building" disabled={stop === lastStop} onClick={() => stepBy(1)}>
            <Arrow />
          </button>
        </nav>
      </div>
    </section>
  );
}
