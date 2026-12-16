import Image from "next/image";
import { useLayoutEffect, useRef, useState } from "react";
import { PrimeIcon } from "@/components/ui/PrimeIcon";
import { GUIDE_PATH } from "@/lib/data/portal-demo";
import type { Floor } from "./directory";
import { plans } from "./plans";

export function PlanDialog({ floor, close }: { floor: Floor; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [error, setError] = useState(false);
  const [width, height] = plans[floor.code].size;
  useLayoutEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);
  // Crop the index column from each original sheet while preserving the center on zoom.
  useLayoutEffect(() => {
    const viewport = scroll.current!;
    const sheet = viewport.firstElementChild as HTMLElement;
    function fit() {
      const cx =
        (viewport.scrollLeft + viewport.clientWidth / 2) / Math.max(sheet.offsetWidth, viewport.clientWidth);
      const cy =
        (viewport.scrollTop + viewport.clientHeight / 2) /
        Math.max(sheet.offsetHeight, viewport.clientHeight);
      const scale = Math.min(viewport.clientWidth / 592, viewport.clientHeight / height) * zoom;
      sheet.style.width = 592 * scale + "px";
      sheet.style.height = height * scale + "px";
      viewport.scrollLeft = cx * sheet.offsetWidth - viewport.clientWidth / 2;
      viewport.scrollTop = cy * sheet.offsetHeight - viewport.clientHeight / 2;
    }
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [zoom, height]);
  return (
    <dialog
      className="fd-dialog"
      ref={dialog}
      aria-labelledby="fd-title"
      onCancel={close}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div className="fd-bar">
        <h3 id="fd-title">{floor.name} · Floor plan</h3>
        <button
          type="button"
          id="fd-minus"
          disabled={zoom === 1}
          onClick={() => setZoom(zoom - 0.5)}
          aria-label="Zoom out"
        >
          <PrimeIcon icon="minus" />
        </button>
        <button type="button" id="fd-fit" onClick={() => setZoom(1)} aria-label="Fit plan to screen">
          <PrimeIcon icon="arrows-alt" />
        </button>
        <button
          type="button"
          id="fd-plus"
          disabled={zoom === 3}
          onClick={() => setZoom(zoom + 0.5)}
          aria-label="Zoom in"
        >
          <PrimeIcon icon="plus" />
        </button>
        <button type="button" id="fd-close" onClick={close} aria-label="Close plan" autoFocus>
          <PrimeIcon icon="times" />
        </button>
      </div>
      <div
        className="fd-scroll"
        ref={scroll}
        tabIndex={0}
        aria-label="Detailed floor plan"
        onPointerDown={(e) => {
          if (e.pointerType !== "mouse" || zoom === 1) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = {
            x: e.clientX + e.currentTarget.scrollLeft,
            y: e.clientY + e.currentTarget.scrollTop,
          };
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          e.currentTarget.scrollLeft = drag.current.x - e.clientX;
          e.currentTarget.scrollTop = drag.current.y - e.clientY;
        }}
        onLostPointerCapture={() => (drag.current = null)}
      >
        <div className="fd-sheet">
          {error ? (
            <p role="alert">Unable to load this plan. Please close it and try again.</p>
          ) : (
            <Image
              unoptimized
              loading="eager"
              src={GUIDE_PATH + "/plan?floor=" + floor.code}
              width={width}
              height={height}
              alt={"The Fleet — " + floor.name + " detailed plan"}
              draggable={false}
              onError={() => setError(true)}
              style={{ width: (width / 592) * 100 + "%", left: (-480 / 592) * 100 + "%", height: "auto" }}
            />
          )}
        </div>
      </div>
    </dialog>
  );
}
