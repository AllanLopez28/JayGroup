"use client";
import { useEffect, type RefObject } from "react";
import { facadeSlides as SLIDES } from "@/lib/data/hero";
import { createFacadeStage } from "@/components/sections/hero/facadeStage";
const N = SLIDES.length,
  AUTOPLAY_MS = 6500;
const wrap = (x: number, n: number) => ((x % n) + n) % n;
const wrapOffset = (x: number) => wrap(x + N / 2, N) - N / 2;
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const easeExpo = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));

export function useFacadeReel(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const hero = root.current;
    if (hero) return mount(hero);
  }, [root]);
}
function mount(hero: HTMLElement) {
  const controller = new AbortController();
  const { signal } = controller;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let reduce = motion.matches;
  motion.addEventListener(
    "change",
    () => {
      reduce = motion.matches;
      restartAutoplay();
    },
    { signal },
  );
  const canvas = hero.querySelector("canvas")!;
  const fallback = hero.querySelector<HTMLElement>("[data-fallback]")!;
  const bds = hero.querySelectorAll<HTMLElement>("[data-backdrop] div");
  const segs = Array.from(hero.querySelectorAll("button"), (b, i) => {
    b.addEventListener(
      "click",
      () => {
        goTo(i);
        restartAutoplay();
      },
      { signal },
    );
    return { b, bar: b.querySelector("b")! };
  });
  function roll(el: HTMLElement, text: string, dir: number) {
    const cur = el.lastElementChild;
    if (cur && cur.textContent === text) return;
    const next = document.createElement("span");
    next.textContent = text;
    el.append(next);
    if (!cur || reduce) {
      if (cur) cur.remove();
      return;
    }
    cur.setAttribute("data-out", "");
    const d = dir >= 0 ? 1 : -1;
    const opt: KeyframeAnimationOptions = {
      duration: 750,
      easing: "cubic-bezier(0.16, 1, 0.3, 1)",
      fill: "both",
    };
    cur.animate(
      [
        { transform: "translateY(0)", opacity: 1 },
        { transform: `translateY(${-105 * d}%)`, opacity: 0 },
      ],
      opt,
    ).onfinish = () => cur.remove();
    next.animate(
      [
        { transform: `translateY(${105 * d}%)`, opacity: 0 },
        { transform: "translateY(0)", opacity: 1 },
      ],
      { ...opt, delay: 60 },
    );
  }

  const cntEl = hero.querySelector<HTMLElement>("[data-counter]")!,
    liveEl = hero.querySelector<HTMLElement>("[aria-live]")!;
  let shown = -1;
  function showActive(i: number, dir: number) {
    if (i === shown) return;
    shown = i;
    roll(cntEl, String(i + 1).padStart(2, "0"), dir);
    liveEl.textContent = SLIDES[i].full;
    segs.forEach((g, k) => {
      g.b.setAttribute("aria-selected", String(k === i));
      if (k !== i) g.bar.style.transform = "scaleX(0)";
    });
  }

  /* ── Motion state & input ─────────────────────────────────── */
  let target = 0,
    pos = 0,
    prevPos = 0,
    vel = 0;
  let introStart = performance.now();

  function goTo(i: number) {
    const cur = wrap(Math.round(target), N);
    let d = i - cur;
    if (d > N / 2) d -= N;
    if (d < -N / 2) d += N;
    target = Math.round(target) + d;
  }
  function step(d: number) {
    target = Math.round(target) + d;
  }

  let autoT0 = performance.now();
  function restartAutoplay() {
    autoT0 = performance.now();
  }

  let rect = { cx: 0, cy: 0, hw: 200, hh: 200 };
  let dragging = false,
    dragX = 0,
    dragTarget0 = 0,
    lastMoveX = 0,
    lastMoveT = 0,
    flick = 0;
  hero.addEventListener(
    "pointerdown",
    (e) => {
      if (
        !e.isPrimary ||
        e.button !== 0 ||
        (e.target instanceof Element && e.target.closest("a,button"))
      )
        return;
      dragging = true;
      dragX = lastMoveX = e.clientX;
      dragTarget0 = target;
      lastMoveT = performance.now();
      flick = 0;
      hero.setPointerCapture(e.pointerId);
    },
    { signal },
  );
  hero.addEventListener(
    "pointermove",
    (e) => {
      cursorTarget.x = e.clientX;
      cursorTarget.y = e.clientY;
      if (!dragging || !e.isPrimary) return;
      target = dragTarget0 - (e.clientX - dragX) / Math.max(320, rect.hw * 1.4);
      const now = performance.now();
      flick = (e.clientX - lastMoveX) / Math.max(1, now - lastMoveT);
      lastMoveX = e.clientX;
      lastMoveT = now;
    },
    { signal },
  );
  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    // A quick flick always advances one building in its direction; a slow release snaps to the nearest
    if (Math.abs(flick) > 0.45)
      target = flick < 0 ? Math.floor(target) + 1 : Math.ceil(target) - 1;
    else target = Math.round(target);
    restartAutoplay();
  };
  hero.addEventListener("pointerup", endDrag, { signal });
  hero.addEventListener("pointercancel", endDrag, { signal });

  let wheelTimer = 0;
  hero.addEventListener(
    "wheel",
    (e) => {
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : 0;
      if (!d) return;
      e.preventDefault();
      target += d / 900;
      clearTimeout(wheelTimer);
      wheelTimer = window.setTimeout(() => {
        target = Math.round(target);
        restartAutoplay();
      }, 140);
    },
    { passive: false, signal },
  );

  hero.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") e.preventDefault();
      if (e.key === "ArrowRight") {
        step(1);
        restartAutoplay();
      }
      if (e.key === "ArrowLeft") {
        step(-1);
        restartAutoplay();
      }
    },
    { signal },
  );

  const cursor = hero.querySelector<HTMLElement>("[data-cursor]")!;
  const cursorTarget = { x: -200, y: -200 },
    cursorPos = { x: -200, y: -200 };
  let pointerInside = false;
  hero.addEventListener(
    "pointerenter",
    (e) => (pointerInside = e.pointerType === "mouse"),
    { signal },
  );
  hero.addEventListener("pointerleave", () => (pointerInside = false), {
    signal,
  });

  const stage = createFacadeStage(canvas);
  let W = 0,
    H = 0,
    FRAME = 14,
    resizeTimer = 0,
    loaded = 0,
    fontsReady = false;
  function buildLayers() {
    if (fontsReady) SLIDES.forEach((_, i) => stage?.buildLayer(i));
  }
  function resize() {
    W = hero.clientWidth;
    H = hero.clientHeight;
    FRAME = parseFloat(getComputedStyle(hero).getPropertyValue("--frame"));
    const header = document.querySelector<HTMLElement>(
      "header.header-safe-top",
    );
    stage?.resize(
      W,
      H,
      Math.min(window.devicePixelRatio || 1, 2),
      FRAME,
      header ? header.offsetHeight + header.offsetTop : 0,
    );
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(buildLayers, 120);
  }
  resize();
  window.addEventListener("resize", resize, { signal });
  stage?.font
    .then(() => {
      if (signal.aborted) return;
      fontsReady = true;
      buildLayers();
    })
    .catch(() => showFallback());
  function showFallback() {
    if (signal.aborted) return;
    canvas.hidden = true;
    fallback.replaceChildren(...images);
  }
  const images = SLIDES.map((s, i) => {
    const img = new Image();
    img.alt = "";
    img.decoding = "async";
    img.addEventListener(
      "load",
      () => {
        loaded++;
        stage?.load(i, img);
        if (fontsReady) stage?.buildLayer(i);
      },
      { signal },
    );
    img.src = s.src;
    return img;
  });
  canvas.addEventListener("webglcontextlost", showFallback, { signal });
  if (!stage) showFallback();
  function cardRect(speed: number, intro: number) {
    const hw = (W - 2 * FRAME) / 2,
      hh = (H - 2 * FRAME) / 2;
    const k = 1 - 0.06 * Math.min(1, speed); // the card recedes while moving
    const iw = 0.01 + 0.99 * easeExpo(clamp((intro - 0.05) / 0.75, 0, 1)); // opens from a slit of light
    const ih = 0.6 + 0.4 * easeExpo(clamp(intro / 0.6, 0, 1));
    return { cx: W / 2, cy: H / 2, hw: hw * k * iw, hh: hh * k * ih };
  }

  /* ── Frame loop ───────────────────────────────────────────── */
  let last = performance.now();
  function frame(now: number) {
    const dt = Math.min(64, now - last) / 16.667;
    last = now;
    const intro = reduce ? 1 : clamp((now - introStart) / 1900, 0, 1);
    if (intro > 0.45 && !hero.hasAttribute("data-ready"))
      hero.setAttribute("data-ready", "");

    const allLoaded = loaded === N;
    if (
      !reduce &&
      !dragging &&
      intro >= 1 &&
      allLoaded &&
      document.visibilityState === "visible"
    ) {
      const t = (now - autoT0) / AUTOPLAY_MS;
      segs[wrap(Math.round(target), N)].bar.style.transform =
        `scaleX(${clamp(t, 0, 1)})`;
      if (t >= 1) {
        step(1);
        autoT0 = now;
      }
    }

    const ease = reduce ? 1 : 1 - Math.pow(1 - 0.07, dt);
    pos += (target - pos) * ease;
    if (Math.abs(target - pos) < 0.0004) pos = target;
    const dp = (pos - prevPos) / Math.max(dt, 0.001);
    prevPos = pos;
    vel +=
      ((reduce ? 0 : clamp(dp * 11, -1, 1)) - vel) * Math.min(1, 0.22 * dt);
    if (pos === target && Math.abs(vel) < 0.004) vel = 0; // settle completely at rest
    const speed = Math.abs(vel);

    rect = cardRect(speed, intro);
    const active = wrap(Math.round(pos), N);
    if (intro > 0.3) showActive(active, Math.sign(target - pos) || 1);
    bds.forEach((d, i) => {
      d.style.opacity = Math.max(0, 1 - Math.abs(wrapOffset(i - pos))).toFixed(
        3,
      );
    });

    // Cursor
    cursorPos.x += (cursorTarget.x - cursorPos.x) * Math.min(1, 0.2 * dt);
    cursorPos.y += (cursorTarget.y - cursorPos.y) * Math.min(1, 0.2 * dt);
    const hr = hero.getBoundingClientRect();
    const overUi = document
      .elementFromPoint(cursorTarget.x, cursorTarget.y)
      ?.closest("a,button");
    const showCursor = (pointerInside && !overUi) || dragging;
    cursor.toggleAttribute("data-show", showCursor);
    hero.toggleAttribute("data-grab", showCursor);
    const sx = 1 + speed * 0.5,
      sy = 1 - speed * 0.2,
      press = dragging ? 0.82 : 1;
    cursor.style.transform = `translate3d(${(cursorPos.x - hr.left).toFixed(1)}px, ${(cursorPos.y - hr.top).toFixed(1)}px, 0) scale(${press * sx}, ${press * sy})`;

    if (canvas.hidden)
      images.forEach((img, i) =>
        img.toggleAttribute("data-active", i === active),
      );
    else
      stage?.draw(
        rect,
        pos,
        vel,
        reduce ? 1 : clamp((intro - 0.15) / 0.85, 0, 1),
        now,
      );
    raf = requestAnimationFrame(frame);
  }
  let raf = 0,
    visible = false,
    pausedAt = performance.now();
  function sync() {
    if (visible && !document.hidden) {
      if (raf) return;
      last = performance.now();
      introStart += last - pausedAt;
      autoT0 += last - pausedAt;
      raf = requestAnimationFrame(frame);
    } else if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
      pausedAt = performance.now();
    }
  }
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  });
  observer.observe(hero);
  document.addEventListener("visibilitychange", sync, { signal });
  return () => {
    controller.abort();
    observer.disconnect();
    cancelAnimationFrame(raf);
    clearTimeout(resizeTimer);
    clearTimeout(wheelTimer);
    stage?.dispose();
    fallback.replaceChildren();
    canvas.hidden = false;
    if (stage && !canvas.isConnected)
      canvas
        .getContext("webgl")
        ?.getExtension("WEBGL_lose_context")
        ?.loseContext();
  };
}
