"use client";

// Small presentational primitives for the staff panel (reference class names, .adm scope).

import { CAPABILITY_LABEL } from "@/lib/admin/commands";
import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/admin/icons";
import { statusDef, fill, type StatusKind, type StatusVars } from "@/lib/admin/status";
import { initials } from "@/lib/admin/selectors";
import type { Capability } from "@/lib/admin/types";

export function PageHead({ eyebrow, title, lead, children }: { eyebrow: string; title: string; lead?: ReactNode; children?: ReactNode }) {
  return (
    <div className="phead">
      <div>
        <p className="aeyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        {lead ? <p className="lead">{lead}</p> : null}
      </div>
      {children ? <div className="row">{children}</div> : null}
    </div>
  );
}

export function Pill({ kind, status, vars, label }: { kind: StatusKind; status: string; vars?: StatusVars; label?: string }) {
  const d = statusDef(kind, status);
  return <span className={`pill t-${d.t}`}>{label ?? fill(d.a, vars)}</span>;
}

export function Tone({ tone, children }: { tone: "ok" | "warn" | "err" | "info" | "neutral" | "brass"; children: ReactNode }) {
  return <span className={`pill t-${tone}`}>{children}</span>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

export function Who({ name, sub, anonymous }: { name: string; sub?: ReactNode; anonymous?: boolean }) {
  if (anonymous) return <span className="muted">Anonymous</span>;
  return (
    <span className="awho">
      <span className="av">{initials(name)}</span>
      <span>
        <b>{name}</b>
        {sub ? <small>{sub}</small> : null}
      </span>
    </span>
  );
}

/** Tooltip text for controls a demo profile can't use. */
export function capTitle(cap: Capability, allowed: boolean): string | undefined {
  return allowed ? undefined : `Your demo profile can't ${CAPABILITY_LABEL[cap]}`;
}

export function Card({ title, sub, actions, children, p0, className = "" }: { title?: ReactNode; sub?: ReactNode; actions?: ReactNode; children: ReactNode; p0?: boolean; className?: string }) {
  return (
    <section className={`card${p0 ? " p0" : ""} ${className}`}>
      {title || actions ? (
        <div className="chead" style={p0 ? { padding: "16px 20px 0" } : undefined}>
          <div>
            {title ? <h2>{title}</h2> : null}
            {sub ? <span className="sub">{sub}</span> : null}
          </div>
          {actions ? <div className="row">{actions}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function Kpi({ label, value, sub, href, tone, meter, hint }: { label: string; value: ReactNode; sub?: ReactNode; href: string; tone?: "alert" | "dark"; meter?: number; hint?: ReactNode }) {
  return (
    <Link href={href} className={`kpi${tone ? ` ${tone}` : ""}`} style={{ textDecoration: "none" }}>
      <span className="k">
        {label}
        {hint ? <span>{hint}</span> : null}
      </span>
      <span className="v">{value}</span>
      {meter != null ? (
        <span className="meter">
          <i style={{ width: `${Math.max(0, Math.min(100, meter))}%` }} />
        </span>
      ) : null}
      {sub ? <span className="s">{sub}</span> : null}
    </Link>
  );
}

export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Tabs<T extends string>({ value, tabs, onChange, label }: { value: T; tabs: { value: T; label: string; badge?: number }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {tabs.map((t) => (
        <button key={t.value} type="button" role="tab" aria-selected={value === t.value} onClick={() => onChange(t.value)}>
          {t.label}
          {t.badge ? <span className="badge">{t.badge}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ on, onClick, label, disabled, title }: { on: boolean; onClick: () => void; label: string; disabled?: boolean; title?: string }) {
  return <button type="button" className="toggle" aria-pressed={on} aria-label={label} onClick={onClick} disabled={disabled} title={title} />;
}

export function Stars({ n }: { n: number }) {
  return (
    <span className="stars" aria-label={`${n} of 5 stars`}>
      {"★".repeat(n)}
      <i>{"★".repeat(5 - n)}</i>
    </span>
  );
}

export function Timeline({ items }: { items: { title: ReactNode; sub?: ReactNode }[] }) {
  if (!items.length) return <p className="muted">No events yet.</p>;
  return (
    <ol className="tl">
      {items.map((it, i) => (
        <li key={i}>
          <span className="dot" />
          <span>
            {it.title}
            {it.sub ? <small>{it.sub}</small> : null}
          </span>
        </li>
      ))}
    </ol>
  );
}

export function Kv({ rows }: { rows: [ReactNode, ReactNode][] }) {
  return (
    <dl className="kv">
      {rows.map(([k, v], i) => (
        <div key={i} style={{ display: "contents" }}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function SyncNote({ title = "What the resident sees", children }: { title?: string; children: ReactNode }) {
  return (
    <div className="sync">
      <Icon name="eye" />
      <div>
        <b>{title}</b>
        {children}
      </div>
    </div>
  );
}

export function Alert({ tone, title, children }: { tone: "ok" | "warn" | "err" | "info"; title?: ReactNode; children?: ReactNode }) {
  return (
    <div className={`alert ${tone}`} role={tone === "err" ? "alert" : undefined}>
      <div>
        {title ? <b>{title}</b> : null}
        {children}
      </div>
    </div>
  );
}

/** Right-side drawer. Closes on Escape and scrim click; focuses the close button on open. */
export function Drawer({ open, onClose, eyebrow, title, children, footer }: { open: boolean; onClose: () => void; eyebrow?: ReactNode; title: ReactNode; children: ReactNode; footer?: ReactNode }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, [open, onClose]);
  return (
    <>
      <div className={`scrim${open ? " on" : ""}`} onClick={onClose} aria-hidden="true" />
      <aside className={`drawer${open ? " on" : ""}`} role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : "Details"} aria-hidden={!open}>
        {open ? (
          <>
            <div className="dh">
              <div>
                {eyebrow ? <p className="aeyebrow">{eyebrow}</p> : null}
                <h2>{title}</h2>
              </div>
              <button ref={closeRef} type="button" className="xbtn" onClick={onClose} aria-label="Close">
                <Icon name="close" />
              </button>
            </div>
            <div className="db">{children}</div>
            {footer ? <div className="df">{footer}</div> : null}
          </>
        ) : null}
      </aside>
    </>
  );
}

export function IconBadge({ name, urgent }: { name: IconName; urgent?: boolean }) {
  return (
    <span className={`ic${urgent ? " u" : ""}`}>
      <Icon name={name} />
    </span>
  );
}

export function Field({ label, children, error, hint }: { label: string; children: ReactNode; error?: string; hint?: ReactNode }) {
  return (
    <label className="field">
      {label}
      {children}
      {hint ? <span className="fhint">{hint}</span> : null}
      {error ? (
        <span className="ferr" role="alert">
          {error}
        </span>
      ) : null}
    </label>
  );
}
