"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties, PointerEvent, ReactNode } from "react";
import { ArrowIcon } from "@/components/ui/ArrowIcon";
import type { SpaceStatus } from "@/lib/types";
import { useSpaceFilter } from "./CommercialList";
import styles from "./Commercial.module.css";

type Slide = { key: string; status: SpaceStatus; card: ReactNode };
type Drag = { id: number; x: number; left: number; started: boolean };

const offsetOf = (list: HTMLElement, item: HTMLElement) =>
  item.getBoundingClientRect().left - list.getBoundingClientRect().left + list.scrollLeft;

const pad = (value: number) => String(value).padStart(2, "0");

export function SpaceCarousel({ label, buildingName, meta, slides }: {
  label: string;
  buildingName: string;
  meta?: ReactNode;
  slides: Slide[];
}) {
  const { key, matches } = useSpaceFilter();
  const track = useRef<HTMLUListElement>(null);
  const drag = useRef<Drag | null>(null);
  const suppressClick = useRef(false);
  const [position, setPosition] = useState({ index: 0, start: true, end: true });
  const visible = slides.filter(({ status }) => matches(status));
  const count = visible.length;

  const visibleItems = useCallback(
    () => Array.from(track.current?.children ?? []).filter((item): item is HTMLElement => item instanceof HTMLElement && !item.hidden),
    [],
  );

  const update = useCallback(() => {
    const list = track.current;
    if (!list) return;
    const items = visibleItems();
    const left = list.scrollLeft;
    const start = left <= 2;
    const end = left >= list.scrollWidth - list.clientWidth - 2;
    let index = 0;
    let closest = Infinity;
    items.forEach((item, i) => {
      const distance = Math.abs(offsetOf(list, item) - left);
      if (distance < closest) {
        closest = distance;
        index = i;
      }
    });
    if (end && !start) index = items.length - 1;
    setPosition((previous) => (previous.index === index && previous.start === start && previous.end === end ? previous : { index, start, end }));
  }, [visibleItems]);

  useEffect(() => {
    const list = track.current;
    if (!list) return;
    const observer = new ResizeObserver(update);
    observer.observe(list);
    return () => observer.disconnect();
  }, [update]);

  // A new filter starts every carousel from its first card.
  useEffect(() => {
    const list = track.current;
    if (!list) return;
    list.scrollLeft = 0;
    update();
  }, [key, update]);

  function scrollToCard(list: HTMLUListElement, left: number) {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    list.scrollTo({ left, behavior: reduce ? "instant" : "smooth" });
  }

  function step(direction: number, from?: number) {
    const list = track.current;
    if (!list) return;
    const origin = from ?? list.scrollLeft;
    const offsets = visibleItems().map((item) => offsetOf(list, item));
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

  const single = count < 2;

  return (
    <div className={styles.carousel}>
      <div className={styles.buildingMeta} data-single={single || undefined}>
        {meta}
        {!single && (
          <div className={styles.carouselControls}>
            <span className={styles.position} aria-hidden="true"><b>{pad(position.index + 1)}</b> / {pad(count)}</span>
            <button type="button" className={`${styles.navArrow} ${styles.reverse}`} disabled={position.start} aria-label={`Previous space in ${buildingName}`} onClick={() => step(-1)}>
              <ArrowIcon className={styles.icon} />
            </button>
            <button type="button" className={styles.navArrow} disabled={position.end} aria-label={`Next space in ${buildingName}`} onClick={() => step(1)}>
              <ArrowIcon className={styles.icon} />
            </button>
          </div>
        )}
      </div>
      <ul
        ref={track}
        className={styles.track}
        data-single={single || undefined}
        tabIndex={0}
        aria-label={label}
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
        {slides.map(({ key: slideKey, card }) => {
          const order = visible.findIndex((slide) => slide.key === slideKey);
          return (
            <li key={slideKey} hidden={order < 0} style={{ "--order": Math.max(order, 0) } as CSSProperties}>
              {card}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
