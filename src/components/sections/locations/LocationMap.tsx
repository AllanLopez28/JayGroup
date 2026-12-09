import type { CSSProperties } from "react";
import { locations } from "@/lib/data/locations";
import { buildingHeight, floorHeight, mapHeight, mapWidth, routeLength, routePoints } from "./camera";
import { mapLand } from "./map-land";
import styles from "./Locations.module.css";

function BuildingMass({
  width,
  depth,
  height,
  x = 0,
  y = 0,
}: {
  width: number;
  depth: number;
  height: number;
  x?: number;
  y?: number;
}) {
  const west = -width / 2;
  const north = -depth / 2;
  const faces = [
    { className: styles.fn, width, height, x: west, y: north, rotation: "rotateX(90deg)", origin: "50% 0" },
    { className: styles.fw, width: height, height: depth, x: west, y: north, rotation: "rotateY(-90deg)", origin: "0 50%" },
    { className: styles.fe, width: height, height: depth, x: -west, y: north, rotation: "rotateY(-90deg)", origin: "0 50%" },
    { className: styles.fs, width, height, x: west, y: -north, rotation: "rotateX(90deg)", origin: "50% 0" },
    { className: styles.ft, width, height: depth, x: west, y: north, rotation: `translateZ(${height}px)`, origin: "0 0" },
  ];

  return (
    <div className={styles.mass} style={{ left: x, top: y }}>
      {faces.map((face) => (
        <div
          key={face.className}
          className={`${styles.f} ${face.className}`}
          style={{
            width: face.width,
            height: face.height,
            transform: `translate(${face.x}px, ${face.y}px) ${face.rotation}`,
            transformOrigin: face.origin,
          }}
        />
      ))}
    </div>
  );
}

export function LocationMap({ stop, goTo }: { stop: number; goTo: (stop: number) => void }) {
  const active = locations[stop - 1];
  const callout = active && [
    active.units && `${active.units} units`,
    active.stories && `${active.stories} stories`,
    active.opening && `${active.status} · ${active.opening}`,
  ].filter(Boolean).join(" · ");

  return (
    <div className={styles.stage} data-location-stage>
      <div className={styles.plane} data-location-plane aria-hidden="true">
        <svg viewBox={`0 0 ${mapWidth} ${mapHeight}`} focusable="false">
          <rect className={styles.water} width={mapWidth} height={mapHeight} />
          {mapLand.map((land, index) => {
            const className = `${styles.boro} ${land.primary ? styles.main : styles.side}`;
            return land.type === "path"
              ? <path key={index} className={className} d={land.coordinates} />
              : <polygon key={index} className={className} points={land.coordinates} style={{ stroke: "none" }} />;
          })}
          <text className={styles.blabel} x="215" y="420" transform="rotate(-62 215 420)">MANHATTAN</text>
          <text className={styles.blabel} x="250" y="905">BROOKLYN</text>
          <text className={styles.blabel} x="470" y="600">QUEENS</text>
          <text className={styles.blabel} x="470" y="150">THE BRONX</text>
          <text className={styles.wlabel} x="95" y="300" transform="rotate(-62 95 300)">Hudson River</text>
          <text className={styles.wlabel} x="262" y="565" transform="rotate(-70 262 565)">East River</text>
          <polyline className={styles.routeAll} points={routePoints} />
          <polyline
            className={styles.route}
            data-location-route
            points={routePoints}
            strokeDasharray={`${routeLength} ${routeLength}`}
            strokeDashoffset={routeLength}
          />
        </svg>
        {locations.map((building, index) => {
          const { id, x, y, stories, opening } = building;
          const height = buildingHeight(stories, opening);
          const width = (stories ?? 0) >= 17 ? 11 : 14;
          return (
            <div
              key={id}
              data-location-building
              data-active={index === stop - 1 || undefined}
              data-visited={index < stop - 1 || undefined}
              data-development={Boolean(opening) || undefined}
              className={styles.bld}
              style={{ left: x, top: y, "--S": `${floorHeight}px`, "--footprint": `${opening ? 18 : width}px` } as CSSProperties}
            >
              <div className={styles.ring} />
              <div className={styles.shade} />
              {opening ? (
                <>
                  <BuildingMass width={7} depth={7} height={height} x={-5.5} y={2} />
                  <BuildingMass width={7} depth={7} height={height * 0.86} x={5.5} y={-3} />
                </>
              ) : <BuildingMass width={width} depth={11} height={height} />}
            </div>
          );
        })}
      </div>
      <div className={styles.labels} data-idle={stop === 0 || undefined}>
        {locations.map(({ id, name }, index) => (
          <button
            key={id}
            type="button"
            className={styles.chip}
            data-location-marker
            data-active={index === stop - 1 || undefined}
            data-visited={index < stop - 1 || undefined}
            aria-label={`${index + 1}. ${name}`}
            aria-current={index === stop - 1 || undefined}
            onClick={() => goTo(index + 1)}
            style={{ "--i": index } as CSSProperties}
          >
            {index + 1}
          </button>
        ))}
        <div className={styles.call} data-location-callout hidden={!active} aria-hidden="true">
          <div className={styles.ch}>{active?.neighborhood}</div>
          <div className={styles.cn}>{active?.name}</div>
          <div className={styles.cf}>{callout}</div>
        </div>
        {/* First view only: says the map responds to clicks before anyone tries. */}
        <p className={styles.hint} hidden={stop !== 0} aria-hidden="true">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
            <path d="M6 8.5V3.2a1.2 1.2 0 0 1 2.4 0v4.3m0-.8a1.2 1.2 0 0 1 2.4 0v1m0-.4a1.2 1.2 0 0 1 2.4 0V11a4 4 0 0 1-4 4H8.6a4 4 0 0 1-3.2-1.6L3 10.2a1.2 1.2 0 0 1 1.9-1.4L6 10" />
          </svg>
          Select a building to explore
        </p>
      </div>
    </div>
  );
}
