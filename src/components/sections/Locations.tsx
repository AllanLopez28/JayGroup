"use client";

import Image from "next/image";
import { locations } from "@/lib/data/locations";
import { lastStop } from "./locations/camera";
import { LocationMap } from "./locations/LocationMap";
import styles from "./locations/Locations.module.css";
import { useLocationJourney } from "./locations/useLocationJourney";

const total = locations.length;
const numbered = (stop: number) => String(stop).padStart(2, "0");
const overviewBuilding = locations.find(({ id }) => id === "the-fleet") ?? locations[0];

function picturedBuilding(stop: number) {
  if (stop === 0) return overviewBuilding;
  return locations[stop === lastStop ? 0 : stop - 1];
}

function Arrow({ left = false }: { left?: boolean }) {
  return (
    <svg viewBox="0 0 16 10" aria-hidden="true" focusable="false">
      <path d={left ? "M15 5H1M5 1L1 5l4 4" : "M1 5h14M11 1l4 4-4 4"} />
    </svg>
  );
}

export function Locations() {
  const { sectionRef, selection, goTo, stepBy, onTouchStart, onTouchEnd, onTouchCancel } = useLocationJourney();
  const stop = selection.current;
  const active = locations[stop - 1];
  const overview = stop === 0;
  const photo = picturedBuilding(stop);
  const previousPhoto = picturedBuilding(selection.previous);
  const borough = active?.borough ?? "New York";
  const facts = active ? [
    { label: "Units", value: active.units, suffix: " units" },
    { label: "Stories", value: active.stories, suffix: " stories" },
    { label: "Status", value: active.status },
    { label: "Opening", value: active.opening },
    { label: "Type", value: active.category },
  ].filter(({ value }) => value !== undefined) : [];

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
        <div className={styles.backdrop} aria-hidden="true">
          <p key={borough} className={`${styles.ghost} ${styles.ghostIn}`}>{borough}</p>
        </div>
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
          <div key={stop} className={`${styles.meta} ${overview ? "" : styles.metaIn}`}>
            <p className={styles.nk}>
              {active ? <><b>{numbered(stop)}</b> / {total} · {active.neighborhood}</> :
                overview ? "Manhattan and Brooklyn" : "Inwood to Flatbush"}
            </p>
            <h3 className={styles.nn}>{active?.name ?? (overview ? `${total} buildings` : "The full portfolio")}</h3>
            <p className={styles.na}>
              {active?.address ?? (overview
                ? "Select a building on the map, use the arrows or swipe to explore."
                : "All 16 buildings on one map.")}
            </p>
            {facts.length > 0 && (
              <dl className={styles.nf}>
                {facts.map(({ label, value, suffix }) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}{suffix && <span className={styles.sfx} aria-hidden="true">{suffix}</span>}</dd>
                  </div>
                ))}
              </dl>
            )}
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
