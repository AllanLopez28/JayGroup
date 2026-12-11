"use client";

/**
 * PrimeReact v10 building blocks for the admin overview.
 * No PrimeReact theme is loaded: every `.p-*` class is styled in admin.css under `.adm .px`.
 */

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { Button } from "primereact/button";
import { Card } from "primereact/card";
import { ProgressBar } from "primereact/progressbar";
import { Tag } from "primereact/tag";
import { Timeline } from "primereact/timeline";

/** Button that navigates like a link (PrimeReact Button has no href). */
export function PLinkButton({ href, label, outlined }: { href: string; label: string; outlined?: boolean }) {
  const router = useRouter();
  return (
    <Button
      className="px-btn"
      label={label}
      size="small"
      outlined={outlined}
      rounded
      onMouseEnter={() => router.prefetch(href)}
      onClick={() => router.push(href)}
    />
  );
}

/** Card with the admin heading row (title, optional subtitle and actions). */
export function PCard({ title, sub, actions, children }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <Card
      className="px-card"
      header={
        <div className="px-card-head">
          <div>
            <h2>{title}</h2>
            {sub ? <span className="sub">{sub}</span> : null}
          </div>
          {actions ? <div className="row">{actions}</div> : null}
        </div>
      }
    >
      {children}
    </Card>
  );
}

/** KPI tile: a PrimeReact Card inside a link, with optional ProgressBar meter and alert Tag. */
export function PKpi({
  label,
  value,
  sub,
  href,
  tone,
  meter,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  href: string;
  tone?: "alert" | "dark";
  meter?: number;
}) {
  return (
    <Link href={href} className={`px-kpi${tone ? ` ${tone}` : ""}`} style={{ textDecoration: "none" }}>
      <Card>
        <span className="k">
          {label}
          {tone === "alert" ? <Tag value="Urgent" severity="danger" rounded /> : null}
        </span>
        <span className="v">{value}</span>
        {meter != null ? <ProgressBar value={Math.max(0, Math.min(100, meter))} showValue={false} /> : null}
        {sub ? <span className="s">{sub}</span> : null}
      </Card>
    </Link>
  );
}

export interface ActivityItem {
  id: string;
  action: string;
  actor: string;
  when: string;
  kind: "staff" | "sys" | "";
}

/** Recent activity as a PrimeReact Timeline. */
export function PActivity({ items }: { items: ActivityItem[] }) {
  return (
    <Timeline
      className="px-timeline"
      value={items}
      dataKey="id"
      marker={(item: ActivityItem) => <span className={`px-dot ${item.kind}`} />}
      content={(item: ActivityItem) => (
        <div className="px-ev">
          <span>
            {item.action} <span className="muted">· {item.actor}</span>
          </span>
          <small>{item.when}</small>
        </div>
      )}
    />
  );
}
