import type { CSSProperties } from "react";
import { colors, pad, type Floor, type Amenity } from "./directory";
import { plans, type FloorPlan } from "./plans";

function symbols(positions: FloorPlan["entry"], kind: string) {
  return positions?.map(([x, y, r = 0]) => (
    <use key={x + "-" + y} href={"#fd-" + kind} transform={`translate(${x} ${y}) rotate(${r})`} />
  ));
}

export function FloorMap({
  floor,
  items,
  marked,
}: {
  floor: Floor;
  items: Amenity[];
  marked: number | null;
}) {
  const p = plans[floor.code];
  const caption = items.find((item) => item[0] === marked);
  function markers(pin: boolean) {
    return p.zones.map(([id, x, y, d]) => {
      const [, name, category] = floor.items.find((item) => item[0] === id)!;
      const filtered = !items.some((item) => item[0] === id);
      const state = filtered
        ? " is-filtered is-muted"
        : marked === id
          ? " is-marked"
          : marked !== null
            ? " is-muted"
            : "";
      return (
        <g
          key={id}
          data-room={id}
          className={(pin ? "fd-pin" : "fd-area") + state}
          transform={pin ? `translate(${x} ${y})` : undefined}
          style={{ "--ink": colors[category] } as CSSProperties}
        >
          <title>{name}</title>
          {pin ? (
            <>
              <circle r="21.5" />
              <text y="7">{pad(id)}</text>
            </>
          ) : (
            <path d={d} />
          )}
        </g>
      );
    });
  }
  return (
    <div className="fd-map" id="fp-map">
      <svg viewBox="480 0 592 745" role="img" aria-label={floor.name + " amenity map"}>
        <defs>
          <pattern id="fd-void" width="8" height="8" patternUnits="userSpaceOnUse">
            <path d="M0 8L8 0" stroke="#cbc7bd" strokeWidth="1.4" />
          </pattern>
          <g id="fd-lift" fill="#faf9f6">
            <rect width="22" height="27" />
            <path d="M0 0L22 27M22 0L0 27" />
          </g>
          <g id="fd-stairs" fill="#faf9f6">
            <rect width="25" height="34" />
            <path d="M12 0V34M0 5H25M0 10H25M0 15H25M0 20H25M0 25H25M0 30H25" />
          </g>
          <path id="fd-entry" d="M0 -8L10 6H-10Z" fill="#29364b" />
        </defs>
        <g fill="none" stroke="#dcdad1" strokeWidth="1.6">
          <path d="M504 102H730V175H504ZM504 218H730V375H504ZM950 409H999V682H950Z" strokeDasharray="6 5" />
          <path d="M501 392L630 697H939M1017 32V692" />
        </g>
        <g stroke="#535862" strokeWidth="1.85" fill="none" strokeLinejoin="round">
          <path d={p.outline} fill="#edeae2" />
          {p.hatch && <path d={p.hatch} fill="url(#fd-void)" />}
          {markers(false)}
          <path d={p.details} />
          <path d={p.fine} strokeWidth="1.25" opacity=".7" />
          <g strokeWidth="1.3">
            {symbols(p.stairs, "stairs")}
            {symbols(p.lifts, "lift")}
            {symbols(p.entry, "entry")}
          </g>
          <path d={p.outline} stroke="#3a4350" strokeWidth="3" />
        </g>
        <g className="fd-street">
          <text x="786" y="723">
            Willoughby Street
          </text>
          <text transform="translate(1047 343) rotate(-90)">Fleet Place</text>
          <text transform="translate(550 572) rotate(66)">Flatbush Ave</text>
        </g>
        {markers(true)}
      </svg>
      {caption && (
        <span className="fd-caption" style={{ "--ink": colors[caption[2]] } as CSSProperties}>
          {caption[1]}
        </span>
      )}
    </div>
  );
}
