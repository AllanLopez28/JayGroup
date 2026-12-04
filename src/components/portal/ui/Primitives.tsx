import type { ReactNode } from "react";
import { PortalIcon } from "@/components/portal/icons/PortalIcons";
import type { PortalIconId } from "@/components/portal/icons/PortalIcons";

export function Card({
  children,
  className = "",
  ariaLabel,
  ariaLabelledBy,
}: {
  children: ReactNode;
  className?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
}) {
  return (
    <section
      className={`rp-card ${className}`.trim()}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
    >
      {children}
    </section>
  );
}

export function Alert({
  kind,
  title,
  children,
  className = "",
}: {
  kind: "ok" | "err" | "info" | "warn";
  title: string;
  children?: ReactNode;
  className?: string;
}) {
  const iconName: PortalIconId =
    kind === "ok" ? "ok" : kind === "err" ? "warn" : "info";
  return (
    <div
      className={`rp-alert is-${kind} ${className}`.trim()}
      role={kind === "err" ? "alert" : "status"}
    >
      <PortalIcon name={iconName} size={18} />
      <div>
        <b>{title}</b>
        {children}
      </div>
    </div>
  );
}

export function Tag({
  icon,
  neutral = false,
  children,
}: {
  icon?: PortalIconId;
  neutral?: boolean;
  children: ReactNode;
}) {
  return (
    <span className={`rp-tag ${neutral ? "rp-tag-neutral" : ""}`.trim()}>
      {icon ? <PortalIcon name={icon} size={16} /> : null}
      {children}
    </span>
  );
}

export function StatusPill({
  tone,
  children,
}: {
  tone: "ok" | "pend" | "err" | "muted";
  children: ReactNode;
}) {
  return <span className={`rp-status is-${tone}`}>{children}</span>;
}

export interface SheetRow {
  label: string;
  value: ReactNode;
  highlight?: boolean;
}

export function Sheet({ rows }: { rows: readonly SheetRow[] }) {
  return (
    <div className="rp-sheet">
      {rows.map((row) => (
        <div
          key={row.label}
          className={`rp-sheet-r ${row.highlight ? "is-hi" : ""}`.trim()}
        >
          <span>{row.label}</span>
          <b>{row.value}</b>
        </div>
      ))}
    </div>
  );
}

export interface KeyValueItem {
  label: string;
  value: ReactNode;
  highlight?: boolean;
}

export function KeyValueList({ items }: { items: readonly KeyValueItem[] }) {
  return (
    <dl className="rp-kv">
      {items.map((item) => (
        <div key={item.label} className="contents">
          <dt>{item.label}</dt>
          <dd className={item.highlight ? "is-new" : undefined}>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ProgressBar({
  value,
  max,
  ariaLabel,
}: {
  value: number;
  max: number;
  ariaLabel: string;
}) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div
      className="rp-prog"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-label={ariaLabel}
    >
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}

export function EmptyState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="rp-empty">
      <b>{title}</b>
      {description}
    </div>
  );
}

export interface StepperItem {
  label: string;
  sublabel?: string;
  state: "done" | "current" | "upcoming";
}

export function Stepper({
  items,
  ariaLabel,
}: {
  items: readonly StepperItem[];
  ariaLabel: string;
}) {
  return (
    <ol className="rp-steps" aria-label={ariaLabel}>
      {items.map((item, idx) => (
        <li
          key={item.label}
          className={
            item.state === "done"
              ? "is-done"
              : item.state === "current"
                ? "is-cur"
                : undefined
          }
          aria-current={item.state === "current" ? "step" : undefined}
        >
          <span className="rp-steps-n">
            {item.state === "done" ? "✓" : idx + 1}
          </span>
          <span>
            {item.label}
            {item.sublabel ? <small>{item.sublabel}</small> : null}
          </span>
        </li>
      ))}
    </ol>
  );
}

export interface TrackerItem {
  title: string;
  subtitle: string;
  state: "done" | "current" | "upcoming";
}

export function Tracker({ items }: { items: readonly TrackerItem[] }) {
  return (
    <ol className="rp-track">
      {items.map((item) => (
        <li
          key={item.title}
          className={
            item.state === "done"
              ? "is-done"
              : item.state === "current"
                ? "is-cur"
                : undefined
          }
        >
          <span className="rp-track-dot">
            {item.state === "done" ? <PortalIcon name="ok" size={16} /> : null}
          </span>
          <div>
            <b>{item.title}</b>
            <small>{item.subtitle}</small>
          </div>
        </li>
      ))}
    </ol>
  );
}
