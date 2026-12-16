import { memo } from "react";

const repeat = (n: number) => Array.from({ length: n }, (_, i) => i);
const sides = ["west", "east"] as const;
function face(side: (typeof sides)[number], width: number, top: number) {
  return side === "east"
    ? `matrix(1 -.39 0 1 132 ${top})`
    : `matrix(1 .315 0 1 ${132 - width} ${top - width * 0.315})`;
}
function deck(w: number, y: number) {
  return `M132 ${y}l${-w} ${-0.315 * w} ${w} ${-0.39 * w} ${w} ${0.315 * w}Z`;
}

const Facade = memo(function Facade() {
  return sides.map((side) => {
    const east = side === "east";
    const bays = east
      ? [
          [1, 14],
          [20, 11],
          [33, 13],
          [50, 8],
          [60, 12],
          [74, 13],
        ]
      : [
          [2, 9],
          [13, 12],
          [27, 9],
          [40, 14],
          [56, 8],
          [66, 8],
          [76, 13],
        ];
    const balconies = east
      ? [
          [0, 1],
          [19, 2],
          [68, 1],
          [0, 4],
          [43, 4],
          [18, 5],
          [0, 6],
          [56, 7],
          [16, 8],
          [0, 9],
          [71, 10],
          [22, 11],
        ]
      : [
          [67, 1],
          [30, 2],
          [-2, 2],
          [67, 4],
          [46, 5],
          [14, 5],
          [67, 6],
          [1, 7],
          [37, 8],
          [67, 9],
          [17, 10],
          [67, 11],
        ];
    return (
      <g key={side} transform={face(side, 90, 85)}>
        <rect width="90" height="216" fill={east ? "#ced5dc" : "#8795a6"} />
        {bays.map(([x, w], b) => (
          <g key={x} transform={`translate(${x} 0)`}>
            <rect width={w} height="216" fill={east ? "#53687c" : "#3c5069"} />
            {repeat(12).map((j) => (
              <g key={j} transform={`translate(0 ${j * 18})`}>
                <rect
                  x="1"
                  y="1"
                  width={w - 1.8}
                  height="14.6"
                  fill={["#8396a5", "#acbbc5", "#73899c", "#91a3b4"][(b * 7 + j * j + b * j) % 4]}
                  opacity={east ? 0.86 : 0.58}
                />
                <rect x="1" y="1" width={w - 1.5} height="1.5" fill="#23354a" opacity=".28" />
                <path
                  d={`M${w * 0.57} 1v14.6M0 10h${w}`}
                  stroke={east ? "#516378" : "#384a60"}
                  strokeWidth=".72"
                />
              </g>
            ))}
          </g>
        ))}
        {repeat(6).map((i) => (
          <rect key={i} y={i * 36 + 34.8} width="90" height="1.2" fill={east ? "#dce1e7" : "#9cabbc"} />
        ))}
        <rect x={east ? 0 : 89} width="1" height="216" fill="#e4e7e9" />
        {balconies.map(([x, i]) => (
          <use key={x + "-" + i} href="#fd-balcony" x={x} y={i * 18} />
        ))}
      </g>
    );
  });
});

function Podium({ level, y, h }: { level: number; y: number; h: number }) {
  return (
    <>
      <path d={deck(104, y)} fill="var(--edge)" stroke="var(--rim)" strokeWidth=".9" />
      {sides.map((side) => (
        <g key={side} transform={face(side, 104, y)} className={side}>
          <rect width="104" height={h} fill="var(--panel)" />
          {level < 4 ? (
            repeat(5).map((j) => (
              <g key={j} transform={`translate(${3 + j * 20} 0)`}>
                <rect y="2.5" width="17" height={h - 4} fill="var(--glass)" />
                <rect x="1" y="4" width="7" height={h - 7} fill="var(--light)" opacity=".52" />
                <rect x="9" y="4" width="7" height={h - 7} fill="var(--light)" opacity=".26" />
                <path
                  d={`M0 12h17M0 ${h - 5}h17M4 3v${h - 5}M13 3v${h - 5}`}
                  fill="none"
                  stroke="var(--mullion)"
                  strokeWidth=".86"
                />
                {level === 3 && (
                  <>
                    <rect y="6" width="17" height="3" fill="var(--panel)" />
                    <path d="M2 36v-19h13v19" fill="none" stroke="var(--edge)" strokeWidth=".9" />
                  </>
                )}
              </g>
            ))
          ) : (
            <>
              <rect x="2" y="3" width="100" height={h - 6} fill="var(--glass)" />
              <rect x="2" y="3" width="100" height={h - 6} fill="url(#fd-hatch)" />
              {repeat(4).map((j) => (
                <rect key={j} x={j * 24 + 16} y="3" width="2" height={h - 6} fill="var(--panel)" />
              ))}
              <path d="M2 27h100M2 9h100" stroke="var(--panel)" strokeWidth=".8" />
            </>
          )}
          <rect width="104" height={h} fill="none" stroke="var(--rim)" />
        </g>
      ))}
    </>
  );
}

function Roof() {
  return (
    <>
      {sides.map((side) => (
        <g key={side} transform={face(side, 90, 70)}>
          <rect width="90" height="15" fill="var(--panel)" />
          <rect y="10" width="90" height="4" fill="var(--edge)" />
        </g>
      ))}
      <path d={deck(90, 70)} fill="var(--light)" stroke="var(--rim)" strokeWidth="1.5" />
      <g transform="matrix(1 .315 -1 .39 132 6.55)">
        <rect x="2" y="2" width="86" height="86" fill="none" stroke="var(--panel)" strokeWidth="3" />
        {repeat(12).map((i) => (
          <path key={i} d={`M4 ${6 + i * 7}h82`} stroke="var(--panel)" strokeWidth=".5" />
        ))}
        <rect
          x="12"
          y="10"
          width="33"
          height="61"
          fill="var(--glass)"
          rx="4"
          stroke="var(--rim)"
          strokeWidth="2"
        />
        <rect x="16" y="15" width="25" height="51" fill="var(--panel)" rx="3" />
        {repeat(4).map((i) => (
          <rect key={i} x="50" y={9 + i * 13} width="15" height="7" fill="var(--rim)" rx="1" />
        ))}
        <rect x="72" y="10" width="10" height="68" fill="var(--edge)" />
        <rect x="5" y="77" width="58" height="6" fill="var(--edge)" />
      </g>
      {[
        [60, 43],
        [70, 39],
        [84, 33],
        [190, 35],
        [203, 39],
        [179, 44],
        [156, 54],
        [138, 60],
        [101, 55],
        [112, 59],
      ].map(([x, y], i) => (
        <use key={x} href="#fd-shrub" transform={`translate(${x} ${y}) scale(${i % 3 === 0 ? 1.2 : 0.78})`} />
      ))}
      {sides.map((side) => (
        <g key={side} transform={face(side, 90, 65)}>
          <rect width="90" height="6" fill="var(--rim)" opacity=".28" />
          <path
            d={
              "M0 0H90M0 6H90" +
              repeat(10)
                .map((i) => "M" + i * 10 + " 0v6")
                .join("")
            }
            stroke="var(--rim)"
            strokeWidth=".82"
          />
        </g>
      ))}
    </>
  );
}

// Anchor each floor label to its corresponding slab in the 396 × 520 viewBox.
export const leaders = [
  [213, 51, 48],
  [228, 280, 235],
  [228, 318, 291],
  [228, 356, 347],
  [228, 396, 403],
  [228, 436, 459],
];
export const FleetTower = memo(function FleetTower({ active }: { active: number }) {
  return (
    <svg className="fd-tower" viewBox="0 0 396 520" aria-hidden="true">
      <defs>
        <pattern id="fd-hatch" width="6" height="6" patternUnits="userSpaceOnUse">
          <path d="M0 6L6 0" stroke="#8193a6" strokeWidth=".8" opacity=".45" />
        </pattern>
        <g id="fd-balcony">
          <path d="M0 0h23l-3 5H0Z" fill="#13233b" opacity=".45" />
          <rect x="-1" y="-7" width="23" height="7" fill="#b7c5cf" opacity=".68" />
          <rect x="-2" y="-1" width="25" height="2.4" fill="#edf0ef" rx=".8" />
          <path d="M-1 -1v-6h23v6M6 -7v6M14 -7v6" fill="none" stroke="#e5e9eb" strokeWidth=".65" />
        </g>
        <g id="fd-shrub">
          <path d="M0 1V-6" stroke="var(--edge)" strokeWidth="1.6" />
          <path d="M0 -2C-9 -2 -7 -11 -4 -11Q-1 -18 3 -12C10 -8 5 -2 0 -2" fill="var(--edge)" />
          <ellipse cx="2" cy="-9" rx="3.5" ry="5" fill="var(--panel)" />
        </g>
        <g id="fd-tree" stroke="#a9b8c8" strokeWidth=".8" fill="#27384f">
          <path d="M0 -8C-8 -7 -13 -12 -10 -22Q-11 -29 -6 -30C-4 -42 7 -40 8 -30C16 -23 11 -9 0 -8Z" />
          <path d="M0 0v-29M0 -15l-5 -7M0 -19l6 -6" />
        </g>
      </defs>
      <g opacity=".35" stroke="#8fa2b7" strokeWidth=".75" fill="none">
        <path
          d="M-12 375l144 45 129 -50M-20 389l152 48 143 -56M-15 431l147 46 131 -51M-30 448l162 51 140 -55M28 9v490M236 8v484M132 0v520"
          strokeDasharray="3 4"
        />
        <path d="M-10 398l142 45 128 -50M-10 405l142 45 128 -50M-10 422l142 45 128 -50" />
      </g>
      {[
        [5, 458, 39],
        [4, 419, 39],
        [3, 379, 40],
        [2, 340, 39],
        [1, 301, 39],
      ].map(([level, y, h]) => (
        <g
          key={level}
          className={"building-level" + (level === active ? " is-active" : "")}
          data-level={level}
        >
          <Podium level={level} y={y} h={h} />
        </g>
      ))}
      <Facade />
      <g className={"building-level" + (active === 0 ? " is-active" : "")} data-level="0">
        <Roof />
      </g>
      <g opacity=".75" pointerEvents="none">
        <use href="#fd-tree" transform="translate(16 386) scale(.9)" />
        <use href="#fd-tree" transform="translate(42 397) scale(.68)" />
        <use href="#fd-tree" transform="translate(78 409) scale(.87)" />
        <use href="#fd-tree" transform="translate(194 402) scale(.82)" />
      </g>
      {leaders.map(([x, y, z], i) => (
        <g key={z} className={"fd-lead" + (i === active ? " is-active" : "")} data-level={i}>
          <path d={`M${x} ${y}H241L266 ${z}H286`} fill="none" stroke="currentColor" strokeWidth="1.4" />
          <circle cx={x} cy={y} r="4.3" stroke="#23334c" strokeWidth="1.3" fill="currentColor" />
        </g>
      ))}
    </svg>
  );
});
