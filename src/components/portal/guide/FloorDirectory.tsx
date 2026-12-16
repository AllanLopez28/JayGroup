"use client";

import { useState, useRef, type CSSProperties, type KeyboardEvent } from "react";
import { PrimeIcon } from "@/components/ui/PrimeIcon";
import { CATS, FLOORS, colors, pad, type Category, type Amenity } from "./directory";
import { FleetTower, leaders } from "./FleetTower";
import { FloorMap } from "./FloorMap";
import { PlanDialog } from "./PlanDialog";

const categories = ["ALL", ...Object.keys(CATS)] as ("ALL" | Category)[];

export function FloorDirectory() {
  const [current, setCurrent] = useState(0);
  const [category, setCategory] = useState<Category | "ALL">("ALL");
  const [selected, setSelected] = useState<number | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const [expanded, setExpanded] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const floor = FLOORS[current];
  const matches = (item: Amenity) => category === "ALL" || item[2] === category;
  const items = floor.items.filter(matches);

  function pickFloor(i: number) {
    setCurrent(i);
    if (!FLOORS[i].items.some(matches)) setCategory("ALL");
    setSelected(null);
    setHovered(null);
  }
  function filter(next: typeof category) {
    setCategory(next);
    setSelected(null);
    setHovered(null);
    if (next !== "ALL" && !floor.items.some((item) => item[2] === next)) {
      setCurrent(FLOORS.findIndex((f) => f.items.some((item) => item[2] === next)));
    }
  }
  function navigate(e: KeyboardEvent<HTMLDivElement>) {
    const keyMap: Record<string, number> = {
      ArrowUp: current - 1,
      ArrowLeft: current - 1,
      ArrowDown: current + 1,
      ArrowRight: current + 1,
      Home: 0,
      End: FLOORS.length - 1,
    };
    const next = keyMap[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const index = (next + FLOORS.length) % FLOORS.length;
    pickFloor(index);
    e.currentTarget.querySelector<HTMLButtonElement>("#fl-" + index)?.focus({ preventScroll: true });
  }
  function roomAt(target: EventTarget) {
    const id =
      target instanceof Element ? Number(target.closest("[data-room]")?.getAttribute("data-room")) : null;
    return items.some((item) => item[0] === id) ? id : null;
  }
  return (
    <section className="rp-gd-sec" id="floors" aria-labelledby="floors-t">
      <div className="rp-gd-sec-head">
        <div>
          <h2 id="floors-t">Floor directory</h2>
          <p>25 amenities across six levels. Select a floor on the building or filter by category.</p>
        </div>
      </div>
      <div className="rp-gd-cats" id="rp-gd-cats" role="group" aria-label="Filter by category">
        {categories.map((c) => (
          <button
            type="button"
            key={c}
            className="rp-gd-cat"
            aria-pressed={category === c}
            onClick={() => filter(c)}
          >
            {c === "ALL" ? (
              "All"
            ) : (
              <>
                <i style={{ background: colors[c] }} />
                {CATS[c]}
              </>
            )}
          </button>
        ))}
      </div>
      <div className="rp-gd-floors">
        <div className="fd-blueprint">
          <div
            className="fd-model"
            onClick={(e) => {
              const level = (e.target as Element).closest("[data-level]")?.getAttribute("data-level");
              if (!level) return;
              pickFloor(Number(level));
              if (e.detail && panel.current && panel.current.closest("section")!.clientWidth <= 800) {
                const top = panel.current.getBoundingClientRect().top;
                const keep = Math.max(95, Math.min(248, innerHeight - 474));
                if (top > keep)
                  window.scrollBy({
                    top: top - keep,
                    behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "instant" : "smooth",
                  });
              }
            }}
          >
            <FleetTower active={current} />
            <div
              role="tablist"
              aria-label="Floors at The Fleet"
              aria-orientation="vertical"
              onKeyDown={navigate}
            >
              {FLOORS.map((f, i) => (
                <button
                  type="button"
                  key={f.code}
                  role="tab"
                  id={"fl-" + i}
                  className={
                    "fd-tab" + (current === i ? " is-active" : !f.items.some(matches) ? " is-dim" : "")
                  }
                  aria-selected={current === i}
                  tabIndex={current === i ? 0 : -1}
                  data-level={i}
                  aria-controls="rp-gd-floorpanel"
                  style={{ top: leaders[i][2] / 5.2 + "%" }}
                >
                  <span>{f.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
        <div
          className="rp-gd-floorpanel"
          role="tabpanel"
          id="rp-gd-floorpanel"
          aria-labelledby={"fl-" + current}
          ref={panel}
        >
          <div className="rp-gd-floorpanel-head">
            <span id="fp-code" aria-hidden="true">
              {floor.code}
            </span>
            <div aria-live="polite" aria-atomic="true">
              <h3 id="fp-name">{floor.name}</h3>
              <p id="fp-sub">
                {category !== "ALL" && items.length + " of "}
                {floor.items.length} amenities
              </p>
            </div>
            <button
              type="button"
              className="fd-expand"
              id="fp-expand"
              aria-haspopup="dialog"
              onClick={() => setExpanded(true)}
            >
              <PrimeIcon icon="expand" />
              View plan
            </button>
          </div>
          <div
            className="fd-details"
            onPointerOver={(e) => {
              if (e.pointerType === "mouse") setHovered(roomAt(e.target));
            }}
            onPointerLeave={() => setHovered(null)}
            onClick={(e) => {
              const id = roomAt(e.target);
              if (id !== null) {
                setSelected(selected === id ? null : id);
                setHovered(null);
              }
            }}
          >
            <ul className="rp-gd-amen" id="fp-list">
              {items.map(([n, name, c]) => (
                <li key={n}>
                  <button
                    type="button"
                    data-room={n}
                    style={{ "--ink": colors[c] } as CSSProperties}
                    aria-pressed={selected === n}
                    className={(hovered ?? selected) === n ? "is-marked" : ""}
                  >
                    <span className="fd-id">{pad(n)}</span>
                    <span>
                      <b>{name}</b>
                      <small>{CATS[c]}</small>
                    </span>
                    <PrimeIcon icon="map-marker" />
                  </button>
                </li>
              ))}
            </ul>
            <FloorMap floor={floor} items={items} marked={hovered ?? selected} />
          </div>
        </div>
      </div>
      {expanded && <PlanDialog floor={floor} close={() => setExpanded(false)} />}
    </section>
  );
}
