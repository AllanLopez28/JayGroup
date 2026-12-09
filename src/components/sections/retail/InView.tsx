"use client";

import { useEffect, useRef } from "react";
import type { ComponentPropsWithoutRef, ElementType } from "react";

type InViewProps<T extends ElementType> = { as?: T; rootMargin?: string } & ComponentPropsWithoutRef<T>;

/**
 * Sets `data-in` once the element scrolls into view (one IntersectionObserver, then disconnects).
 * The server renders without it, so CSS can keep content hidden until then.
 */
export function InView<T extends ElementType = "div">({ as, rootMargin = "0px 0px -12% 0px", ...props }: InViewProps<T>) {
  const Tag: ElementType = as ?? "div";
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") {
      node.dataset.in = "";
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      node.dataset.in = "";
      observer.disconnect();
    }, { rootMargin });
    observer.observe(node);
    return () => observer.disconnect();
  }, [rootMargin]);

  return <Tag ref={ref} {...props} />;
}
