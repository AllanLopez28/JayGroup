"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties, PointerEvent, ReactNode } from "react";
import { ArrowIcon } from "@/components/ui/ArrowIcon";
import styles from "./Commercial.module.css";

type Slide = { key: string; card: ReactNode };
type Drag = { id: number; x: number; left: number; started: boolean };

const offsetOf = (list: HTMLElement, item: HTMLElement) =>
  item.getBoundingClientRect().left - list.getBoundingClientRect().left + list.scrollLeft;

export function SpaceCarousel({ title, buildingName, slides }: {
  /** Building heading, on the same line as the arrows. */
  title: ReactNode;
  buildingName: string;
  slides: Slide[];
}) {
  const track = useRef<HTMLUListElement>(null);
  const drag = useRef<Drag | null>(null);
  const suppressClick = useRef(false);
  const progress = useRef<HTMLSpanElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });
  // Everything fits: no arrows and no progress line.
  const fits = edges.start && edges.end;

  const update = useCallback(() => {
    const list = track.current;
    if (!list) return;
    const max = list.scrollWidth - list.clientWidth;
    const start = list.scrollLeft <= 2;
    const end = list.scrollLeft >= max - 2;
    if (progress.current && max > 2) {
      const part = list.clientWidth / list.scrollWidth;
      progress.current.style.width = `${part * 100}%`;
      progress.current.style.marginInlineStart = `${(list.scrollLeft / max) * (1 - part) * 100}%`;
    }
    setEdges((previous) => (previous.start === start && previous.end === end ? previous : { start, end }));
  }, []);

  useEffect(() => {
    const list = track.current;
    if (!list) return;
    const observer = new ResizeObserver(update);
    observer.observe(list);
    return () => observer.disconnect();
  }, [update]);

  function scrollToCard(list: HTMLUListElement, left: number) {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    list.scrollTo({ left, behavior: reduce ? "instant" : "smooth" });
  }

  function step(direction: number, from?: number) {
    const list = track.current;
    if (!list) return;
    const origin = from ?? list.scrollLeft;
    const offsets = Array.from(list.children, (item) => offsetOf(list, item as HTMLElement));
    const left = direction < 0
      ? offsets.findLast((offset) => offset < origin - 2)
      : offsets.find((offset) => offset > origin + 2);
    if (left !== undefined) scrollToCard(list, left);
  }

  function startDrag(event: PointerEvent<HTMLUListElement>) {
    suppressClick.current = false;
    const list = event.currentTarget;
    if (event.pointerType !== "mouse" || event.button !== 0 || list.scrollWidth <= list.clientWidth + 2) return;
    drag.current = { id: event.pointerId, x: event.clientX, left: list.scrollLeft, started: false };
  }

  function moveDrag(event: PointerEvent<HTMLUListElement>) {
    const current = drag.current;
    if (!current || current.id !== event.pointerId) return;
    const dx = event.clientX - current.x;
    const list = event.currentTarget;
    if (!current.started) {
      if (Math.abs(dx) < 8) return;
      current.started = true;
      suppressClick.current = true;
      list.setPointerCapture(event.pointerId);
      list.dataset.dragging = "";
    }
    event.preventDefault();
    list.scrollLeft = current.left - dx;
  }

  function finishDrag(event: PointerEvent<HTMLUListElement>) {
    const current = drag.current;
    if (!current || current.id !== event.pointerId) return;
    drag.current = null;
    if (!current.started) return;
    const list = event.currentTarget;
    delete list.dataset.dragging;
    if (list.hasPointerCapture(event.pointerId)) list.releasePointerCapture(event.pointerId);
    const dx = event.clientX - current.x;
    if (event.type === "pointerup" && Math.abs(dx) >= 32) {
      step(dx < 0 ? 1 : -1, current.left);
    } else {
      scrollToCard(list, current.left);
    }
  }

  return (
    <div className={styles.carousel}>
      <header className={styles.buildingHeader}>
        {title}
        <div className={styles.carouselControls} hidden={fits}>
          <button type="button" className={`${styles.navArrow} ${styles.reverse}`} disabled={edges.start} aria-label={`Previous space in ${buildingName}`} onClick={() => step(-1)}>
            <ArrowIcon className={styles.icon} />
          </button>
          <button type="button" className={styles.navArrow} disabled={edges.end} aria-label={`Next space in ${buildingName}`} onClick={() => step(1)}>
            <ArrowIcon className={styles.icon} />
          </button>
        </div>
      </header>
      <ul
        ref={track}
        className={styles.track}
        data-count={Math.min(slides.length, 3)}
        data-overflow={!fits || undefined}
        tabIndex={fits ? undefined : 0}
        aria-label={`Spaces in ${buildingName}`}
        onScroll={() => requestAnimationFrame(update)}
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onLostPointerCapture={finishDrag}
        onPointerLeave={() => { if (!drag.current?.started) drag.current = null; }}
        onDragStart={(event) => { if (drag.current) event.preventDefault(); }}
        onClickCapture={(event) => {
          if (!suppressClick.current || event.detail === 0) return;
          suppressClick.current = false;
          event.preventDefault();
          event.stopPropagation();
        }}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
          event.preventDefault();
          step(event.key === "ArrowLeft" ? -1 : 1);
        }}
      >
        {slides.map(({ key, card }, order) => (
          <li key={key} style={{ "--order": order } as CSSProperties}>{card}</li>
        ))}
      </ul>
      <div className={styles.progress} hidden={fits} aria-hidden="true"><span ref={progress} /></div>
    </div>
  );
}
