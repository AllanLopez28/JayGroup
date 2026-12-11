import type { CSSProperties } from "react";

/**
 * A PrimeIcons glyph (https://primereact.org/icons), e.g. `<PrimeIcon icon="calendar" />` → `<i class="pi pi-calendar">`.
 * PrimeIcons is an icon font: size it with `size` (px) or CSS `font-size`; it takes the current text color.
 * Decorative by default (aria-hidden); pass `label` when the icon is the only content conveying meaning.
 */
export interface PrimeIconProps {
  icon: string;
  size?: number;
  className?: string;
  style?: CSSProperties;
  label?: string;
}

export function PrimeIcon({ icon, size, className, style, label }: PrimeIconProps) {
  return (
    <i
      className={`pi pi-${icon}${className ? ` ${className}` : ""}`}
      style={size ? { fontSize: size, ...style } : style}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? "img" : undefined}
    />
  );
}
