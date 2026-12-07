"use client";

import { useEffect, useRef, useState } from "react";
import type { TouchEvent } from "react";
import { locations } from "@/lib/data/locations";
import {
  buildingHeight,
  cameraMatrix,
  clamp,
  getCameraFrame,
  getOverviewCameras,
  lastStop,
  lerp,
  projectPoint,
  restingHeight,
  routeLength,
} from "./camera";

export function useLocationJourney() {
  const sectionRef = useRef<HTMLElement>(null);
  const activeStop = useRef(0);
  const destination = useRef(0);
  const navigate = useRef<(stop: number) => void>(() => {});
  const touch = useRef<{ x: number; y: number; id: number } | null>(null);
  const [selection, setSelection] = useState({ current: 0, previous: 0 });

  useEffect(() => {
    const section = sectionRef.current!;
    const stage = section.querySelector<HTMLElement>("[data-location-stage]")!;
    const plane = stage.querySelector<HTMLElement>("[data-location-plane]")!;
    const route = stage.querySelector<SVGPolylineElement>("[data-location-route]")!;
    const callout = stage.querySelector<HTMLElement>("[data-location-callout]")!;
    const masses = stage.querySelectorAll<HTMLElement>("[data-location-building]");
    const markers = stage.querySelectorAll<HTMLElement>("[data-location-marker]");
    const buildings = locations.map(({ x, y, stories, opening }, index) => ({
      roof: new DOMPoint(x, y),
      height: buildingHeight(stories, opening),
      rise: restingHeight,
      element: masses[index],
      marker: markers[index],
    }));
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    const narrow = matchMedia("(max-width: 900px)");
    let frame = 0;
    let previousTime = 0;
    let width = 0;
    let height = 0;
    let overviews: ReturnType<typeof getOverviewCameras> | undefined;
    let perspective = 1100;
    let progress = activeStop.current;
    let from = progress;
    let startedAt = 0;
    let duration = 0;

    function requestFrame() {
      if (!frame) frame = requestAnimationFrame(render);
    }

    function measure() {
      width = stage.clientWidth;
      height = stage.clientHeight;
      if (!width || !height) return;
      perspective = narrow.matches ? 900 : 1100;
      overviews = getOverviewCameras(width, height, perspective);
      requestFrame();
    }

    function render(time: number) {
      frame = 0;
      if (!width || !height || !overviews) return;

      const fraction = reducedMotion.matches || duration === 0
        ? 1
        : clamp((time - startedAt) / duration, 0, 1);
      progress = lerp(from, destination.current, fraction);
      const { camera, stop, drawn } = getCameraFrame(progress, height, narrow.matches, overviews);
      if (activeStop.current !== stop) {
        activeStop.current = stop;
        setSelection((previous) => ({ current: stop, previous: previous.current }));
      }

      const elapsed = Math.min(0.05, (time - (previousTime || time)) / 1000);
      previousTime = time;
      const riseEasing = reducedMotion.matches ? 1 : 1 - Math.exp(-elapsed * 4.5);
      let moving = fraction < 1;
      const matrix = cameraMatrix(camera, width, height);
      const distant = camera.zoom < 1.2;
      plane.style.transform = matrix.toString();
      route.style.strokeDashoffset = String(routeLength - drawn);

      buildings.forEach((building, index) => {
        const { element, marker, roof, height: fullHeight } = building;
        const target = index < stop ? 1 : restingHeight;
        if (Math.abs(target - building.rise) > 0.001) {
          building.rise = lerp(building.rise, target, riseEasing);
          moving = true;
        } else building.rise = target;

        const roofHeight = fullHeight * building.rise;
        element.style.setProperty("--rise", building.rise.toFixed(4));
        element.style.setProperty("--shadow-length", `${roofHeight * 0.55}px`);
        element.style.setProperty("--shadow-opacity", String(Math.min(1, building.rise * 1.4)));

        roof.z = roofHeight + 4;
        const point = projectPoint(matrix, roof, width, height, perspective);
        marker.style.transform = `translate(${point.x}px, ${point.y}px) translate(-50%, -100%)`;
        marker.style.visibility = point.x < -24 || point.x > width + 24 || point.y < -24 || point.y > height + 24
          ? "hidden"
          : "visible";
        marker.toggleAttribute("data-distant", distant && index >= stop);

        if (index === stop - 1) {
          roof.z = roofHeight + 2;
          const label = projectPoint(matrix, roof, width, height, perspective);
          callout.style.transform = `translate(${label.x}px, ${label.y}px) translate(-50%, calc(-100% - 16px))`;
        }
      });

      if (moving) requestFrame();
    }

    navigate.current = (stop) => {
      const next = clamp(stop, 0, lastStop);
      if (next === destination.current) return;
      from = progress;
      destination.current = next;
      startedAt = performance.now();
      duration = clamp(Math.abs(next - from) * 850, 250, 1400);
      requestFrame();
    };

    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    measure();
    reducedMotion.addEventListener("change", requestFrame);

    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      reducedMotion.removeEventListener("change", requestFrame);
    };
  }, []);

  function stepBy(direction: number) {
    navigate.current(destination.current + direction);
  }

  function onTouchStart(event: TouchEvent) {
    const finger = event.touches.item(0);
    touch.current = finger && event.touches.length === 1
      ? { x: finger.clientX, y: finger.clientY, id: finger.identifier }
      : null;
  }

  function onTouchEnd(event: TouchEvent) {
    const start = touch.current;
    touch.current = null;
    if (!start) return;
    const finger = Array.from(event.changedTouches).find((point) => point.identifier === start.id);
    if (!finger) return;
    const dx = finger.clientX - start.x;
    const dy = finger.clientY - start.y;
    if (Math.abs(dx) >= 45 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      if (event.cancelable) event.preventDefault();
      stepBy(dx < 0 ? 1 : -1);
    }
  }

  return {
    sectionRef,
    selection,
    goTo: (stop: number) => navigate.current(stop),
    stepBy,
    onTouchStart,
    onTouchEnd,
    onTouchCancel: () => { touch.current = null; },
  };
}
