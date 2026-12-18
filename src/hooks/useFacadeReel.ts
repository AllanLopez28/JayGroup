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
  const liveEl = hero.querySelector<HTMLElement>("[aria-live]")!;
  const titles = hero.querySelectorAll<HTMLElement>("[data-title] span");
  // Phones / touch: the building name is plain HTML text, not drawn into the canvas
  const phone = matchMedia("(max-width: 900px), (hover: none)");
  // The custom cursor is display:none on touch screens (CSS), so skip positioning it there
  const noHover = matchMedia("(hover: none)");
  let shown = 0;

  /* ── Motion state & input ─────────────────────────────────── */
  let target = 0,
    pos = 0,
    prevPos = 0,
    vel = 0;
  let introStart = performance.now();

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
    resizeTimer = 0,
    loaded = 0,
    fontsReady = false;
  // One task per layer (each is a few full-screen canvas passes), so the browser can
  // paint and handle input in between instead of stalling on all four at once
  const layerTimers = new Set<number>();
  function queueLayer(i: number) {
    whenNeeded(i, () => {
      if (!stage) return;
      // One step per task (see layerSteps), so the reveal keeps animating meanwhile
      const steps = stage.layerSteps(i);
      const next = () => {
        const t = window.setTimeout(() => {
          layerTimers.delete(t);
          if (!steps.next().done) next();
        });
        layerTimers.add(t);
      };
      next();
    });
  }

  /* During the opening reveal the card rests on slide 0, so only its photo is on screen.
     The other slides' texture uploads and layers (tens to hundreds of ms each on a phone)
     wait until the reveal ends, then run one per task; any drag, key or wheel runs them at
     once. Autoplay still starts only when all four are in. */
  let introDone = false;
  const deferred = new Map<number, () => void>();
  function whenNeeded(i: number, work: () => void) {
    if (introDone || i === 0) return work();
    const prev = deferred.get(i);
    deferred.set(i, prev ? () => (prev(), work()) : work);
  }
  let deferTimer = 0;
  function runDeferred(all: boolean) {
    if (all) {
      clearTimeout(deferTimer);
      deferTimer = 0;
      for (const [i, work] of deferred) {
        deferred.delete(i);
        work();
      }
      return;
    }
    // One slide per task, outside the animation frame
    if (deferTimer || !deferred.size) return;
    deferTimer = window.setTimeout(() => {
      deferTimer = 0;
      const [i, work] = deferred.entries().next().value!;
      deferred.delete(i);
      work();
      runDeferred(false);
    });
  }
  function buildLayers() {
    if (fontsReady) SLIDES.forEach((_, i) => queueLayer(i));
  }
  function resize() {
    W = hero.clientWidth;
    H = hero.clientHeight;
    const header = document.querySelector<HTMLElement>(
      "header.header-safe-top",
    );
    const headerH = header ? header.offsetHeight + header.offsetTop : 0;
    hero.style.setProperty(
      "--title-top",
      `${Math.round(Math.max(H * 0.17, headerH + 32))}px`,
    );
    syncTitleMode();
    stage?.resize(W, H, Math.min(window.devicePixelRatio || 1, 2), headerH);
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(buildLayers, 120);
  }
  function syncTitleMode() {
    hero.toggleAttribute("data-html-title", phone.matches || canvas.hidden);
    stage?.setDrawTitle(!phone.matches);
  }
  resize();
  window.addEventListener("resize", resize, { signal });
  phone.addEventListener("change", resize, { signal });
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
    syncTitleMode();
  }
  const images = SLIDES.map((s, i) => {
    const img = new Image();
    img.alt = "";
    img.decoding = "async";
    img.addEventListener(
      "load",
      () => {
        // Decode off the main thread first; otherwise the texture upload decodes
        // the 2400px photo synchronously and blocks input for hundreds of ms on phones.
        img
          .decode()
          .catch(() => {})
          .then(() => {
            if (signal.aborted) return;
            whenNeeded(i, () => {
              loaded++;
              stage?.load(i, img);
            });
            if (fontsReady) queueLayer(i);
          });
      },
      { signal },
    );
    img.src = s.src;
    return img;
  });
  canvas.addEventListener("webglcontextlost", showFallback, { signal });
  if (!stage) showFallback();
  function cardRect(intro: number) {
    const hw = W / 2, hh = H / 2;
    const iw = 0.01 + 0.99 * easeExpo(clamp((intro - 0.05) / 0.75, 0, 1)); // opens from a slit of light
    const ih = 0.6 + 0.4 * easeExpo(clamp(intro / 0.6, 0, 1));
    return { cx: W / 2, cy: H / 2, hw: hw * iw, hh: hh * ih };
  }

  // Last value written to each inline style, so unchanged frames cost no style work
  const written = {
    opacity: new Map<HTMLElement, string>(),
    transform: new Map<HTMLElement, string>(),
  };
  const setStyle = (
    el: HTMLElement,
    prop: "opacity" | "transform",
    value: string,
  ) => {
    if (written[prop].get(el) === value) return;
    written[prop].set(el, value);
    el.style[prop] = value;
  };

  /* ── Frame loop ───────────────────────────────────────────── */
  let last = performance.now();
  function frame(now: number) {
    const dt = Math.min(64, now - last) / 16.667;
    last = now;
    const intro = reduce ? 1 : clamp((now - introStart) / 1900, 0, 1);
    if (!introDone && (intro >= 1 || dragging || target !== 0 || pos !== 0)) {
      introDone = true;
      // Moved away from slide 0 during the reveal: the others may be on screen, no waiting
      runDeferred(intro < 1);
    }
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
      if (now - autoT0 >= AUTOPLAY_MS) {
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

    rect = cardRect(intro);
    const active = wrap(Math.round(pos), N);
    if (active !== shown) {
      shown = active;
      liveEl.textContent = SLIDES[active].full;
    }
    bds.forEach((d, i) => {
      setStyle(
        d,
        "opacity",
        Math.max(0, 1 - Math.abs(wrapOffset(i - pos))).toFixed(3),
      );
    });
    if (hero.hasAttribute("data-html-title")) {
      const reveal = reduce ? 1 : clamp((intro - 0.35) / 0.65, 0, 1);
      titles.forEach((el, i) => {
        const o = wrapOffset(i - pos);
        setStyle(
          el,
          "opacity",
          (Math.max(0, 1 - Math.abs(o) * 1.8) * reveal).toFixed(3),
        );
        setStyle(
          el,
          "transform",
          `translate3d(${(o * 35).toFixed(2)}%, ${((1 - reveal) * 24).toFixed(1)}px, 0)`,
        );
      });
    }

    // Cursor
    cursorPos.x += (cursorTarget.x - cursorPos.x) * Math.min(1, 0.2 * dt);
    cursorPos.y += (cursorTarget.y - cursorPos.y) * Math.min(1, 0.2 * dt);
    // Hit-testing forces layout; it only matters while a mouse is over the hero
    const overUi = pointerInside
      ? document
          .elementFromPoint(cursorTarget.x, cursorTarget.y)
          ?.closest("a,button")
      : null;
    const showCursor = (pointerInside && !overUi) || dragging;
    cursor.toggleAttribute("data-show", showCursor);
    hero.toggleAttribute("data-grab", showCursor);
    if (!noHover.matches) {
      const hr = hero.getBoundingClientRect();
      const sx = 1 + speed * 0.5,
        sy = 1 - speed * 0.2,
        press = dragging ? 0.82 : 1;
      setStyle(
        cursor,
        "transform",
        `translate3d(${(cursorPos.x - hr.left).toFixed(1)}px, ${(cursorPos.y - hr.top).toFixed(1)}px, 0) scale(${press * sx}, ${press * sy})`,
      );
    }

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
    layerTimers.forEach((t) => clearTimeout(t));
    clearTimeout(deferTimer);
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
