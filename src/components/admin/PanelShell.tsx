"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useAdmin } from "@/components/admin/AdminProvider";
import { Icon, type IconName } from "@/components/admin/icons";
import { adminStore, useAdminSnapshot } from "@/components/admin/store";
import { can } from "@/lib/admin/demo-profiles";
import * as sel from "@/lib/admin/selectors";
import type { Capability } from "@/lib/admin/types";

type Badge = "bookings" | "keys" | "renew" | "feedback";
interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  cap?: Capability;
  badge?: Badge;
}

export const NAV: [string | null, NavItem[]][] = [
  [null, [{ href: "/admin", label: "Overview", icon: "home" }]],
  ["PEOPLE", [
    { href: "/admin/residents", label: "Residents", icon: "users" },
    { href: "/admin/buildings", label: "Buildings & units", icon: "bld" },
  ]],
  ["MONEY", [
    { href: "/admin/rent-ledger", label: "Rent ledger", icon: "ledger", cap: "money" },
    { href: "/admin/card-payments", label: "Card payments", icon: "card", cap: "money" },
  ]],
  ["OPERATIONS", [
    { href: "/admin/bookings", label: "Space bookings", icon: "cal", badge: "bookings" },
    { href: "/admin/extra-keys", label: "Extra keys", icon: "key", badge: "keys" },
    { href: "/admin/renewals", label: "Lease renewals", icon: "renew", badge: "renew" },
  ]],
  ["COMMUNICATION", [
    { href: "/admin/announcements", label: "Announcements", icon: "mega" },
    { href: "/admin/documents", label: "Documents", icon: "doc" },
    { href: "/admin/feedback", label: "Feedback", icon: "chat", badge: "feedback" },
  ]],
  ["SYSTEM", [
    { href: "/admin/spaces", label: "Spaces & pricing", icon: "sliders", cap: "system" },
    { href: "/admin/outbox", label: "Outbox", icon: "mail" },
    { href: "/admin/audit-log", label: "Audit log", icon: "shield" },
    { href: "/admin/settings", label: "Settings", icon: "gear", cap: "system" },
    { href: "/admin/demo-tools", label: "Demo tools", icon: "flask", cap: "demo" },
  ]],
];

const ALL_ITEMS = NAV.flatMap(([, items]) => items);

function currentItem(pathname: string): NavItem {
  return [...ALL_ITEMS].sort((a, b) => b.href.length - a.href.length).find((i) => pathname === i.href || pathname.startsWith(`${i.href}/`)) ?? ALL_ITEMS[0];
}

function Sidebar({ open, onNavigate }: { open: boolean; onNavigate: () => void }) {
  const { state, scope, profile } = useAdmin();
  const pathname = usePathname();
  const c = sel.counts(state, scope);
  const cur = currentItem(pathname);
  return (
    <aside className={`side${open ? " open" : ""}`} id="adm-side">
      <Link className="brand" href="/admin" onClick={onNavigate}>
        <Image src="/brand/blanco-12.png" alt="The Jay Group" width={108} height={58} priority />
        <span>STAFF</span>
      </Link>
      <nav aria-label="Staff portal">
        {NAV.map(([group, items]) => {
          const vis = items.filter((it) => !it.cap || can(profile, it.cap));
          if (!vis.length) return null;
          return (
            <div className="navg" key={group ?? "main"}>
              {group ? <h2>{group}</h2> : null}
              <ul className="nav">
                {vis.map((it) => (
                  <li key={it.href}>
                    <Link href={it.href} aria-current={cur.href === it.href ? "page" : undefined} onClick={onNavigate}>
                      <Icon name={it.icon} />
                      {it.label}
                      {it.badge && c[it.badge] ? <span className="badge">{c[it.badge]}</span> : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </nav>
      <div className="me">
        <div className="awho">
          <span className="av">{profile.initials}</span>
          <span>
            <b>{profile.name}</b>
            <small>{profile.roleLabel}</small>
          </span>
        </div>
        <button className="signout" type="button" onClick={() => adminStore.signOut()}>
          SWITCH DEMO PROFILE
        </button>
      </div>
    </aside>
  );
}

function Crumb() {
  const { state } = useAdmin();
  const pathname = usePathname();
  const cur = currentItem(pathname);
  const rest = pathname.slice(cur.href.length).split("/").filter(Boolean)[0];
  let detail: string | null = null;
  if (rest) {
    const id = decodeURIComponent(rest);
    detail = id === "new" ? "New" : (sel.resident(state, id)?.fullName ?? id);
  }
  return (
    <div className="crumb">
      Staff portal / <b>{cur.label}</b>
      {detail ? (
        <>
          {" "}/ <b>{detail}</b>
        </>
      ) : null}
    </div>
  );
}

function BuildingSelect() {
  const { state, profile, snapshot } = useAdmin();
  const list = sel.profileBuildings(state, profile);
  const single = profile.buildings !== "all" && profile.buildings.length === 1;
  return (
    <label className="bsel">
      <Icon name="bld" />
      <span className="sr">Building</span>
      <select aria-label="Building" value={snapshot.selected} onChange={(e) => adminStore.select(e.target.value)} disabled={single}>
        {!single ? <option value="all">All buildings</option> : null}
        {list.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </select>
    </label>
  );
}

interface Hit {
  label: string;
  sub: string;
  href: string;
}

function Search() {
  const { state, scope } = useAdmin();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const hits = useMemo<Hit[]>(() => {
    const t = q.trim().toLowerCase();
    if (t.length < 2) return [];
    const out: Hit[] = [];
    for (const r of state.residents) {
      const ctx = sel.residentContext(state, r.id);
      if (!ctx || !sel.inScope(scope, ctx.building.id)) continue;
      const primary = sel.primaryOf(state, ctx.lease.id);
      const hay = [r.fullName, r.email ?? "", ctx.unit, ctx.lease.accountNumber].join(" ").toLowerCase();
      if (hay.includes(t)) out.push({ label: r.fullName, sub: `${ctx.building.name} · ${ctx.unit} · ${ctx.lease.accountNumber}${r.isPrimary ? "" : " · co-resident"}`, href: `/admin/residents/${primary?.id ?? r.id}` });
    }
    const id = t.toUpperCase();
    state.payments.filter((p) => p.id.includes(id) && sel.inScope(scope, p.buildingId)).forEach((p) => out.push({ label: p.id, sub: `Card payment · ${sel.money(p.amountCents)}`, href: `/admin/card-payments?open=${p.id}` }));
    state.bookings.filter((b) => b.id.includes(id) && sel.inScope(scope, b.buildingId)).forEach((b) => out.push({ label: b.id, sub: "Space booking", href: `/admin/bookings?open=${b.id}` }));
    state.keys.filter((k) => k.id.includes(id) && sel.inScope(scope, k.buildingId)).forEach((k) => out.push({ label: k.id, sub: "Extra keys", href: `/admin/extra-keys?open=${k.id}` }));
    state.renewals.filter((r) => r.hasOffer && r.id.includes(id) && sel.inScope(scope, sel.lease(state, r.leaseId)?.buildingId ?? "")).forEach((r) => out.push({ label: r.id, sub: "Lease renewal", href: `/admin/renewals/${r.id}` }));
    return out.slice(0, 8);
  }, [q, state, scope]);
  const go = (h: Hit) => {
    setOpen(false);
    setQ("");
    router.push(h.href);
  };
  return (
    <div style={{ position: "relative" }} className="search-wrap">
      <label className="search">
        <Icon name="search" />
        <input
          type="search"
          placeholder="Search resident, unit, payment, ref…"
          aria-label="Search"
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && hits[0]) go(hits[0]);
            if (e.key === "Escape") setOpen(false);
          }}
        />
      </label>
      {open && q.trim().length >= 2 ? (
        <div className="pop" style={{ left: 0, right: "auto" }}>
          <h3>Results</h3>
          {hits.length ? hits.map((h) => (
            <button key={h.href + h.label} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => go(h)}>
              {h.label}
              <span>{h.sub}</span>
            </button>
          )) : <p className="muted" style={{ padding: "4px 10px" }}>No matches in your buildings.</p>}
        </div>
      ) : null}
    </div>
  );
}

function Bell() {
  const { state, scope } = useAdmin();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const c = sel.counts(state, scope);
  const n = c.bookings + c.keys + c.renew + c.feedback;
  const list = sel.tasks(state, scope).slice(0, 8);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button className="bell" type="button" aria-label={`Staff tasks (${n})`} aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="bell" />
        {n ? <span className="dot">{n}</span> : null}
      </button>
      {open ? (
        <div className="pop">
          <h3>Needs your attention</h3>
          {list.length ? list.map((t) => (
            <button key={t.id} type="button" onClick={() => { setOpen(false); router.push(t.href); }}>
              {t.urgent ? "● " : ""}
              {t.title}
              <span>{t.sub}</span>
            </button>
          )) : <p className="muted" style={{ padding: "4px 10px" }}>All caught up.</p>}
        </div>
      ) : null}
    </div>
  );
}

function CapabilityGate({ children }: { children: ReactNode }) {
  const { profile } = useAdmin();
  const pathname = usePathname();
  const item = currentItem(pathname);
  if (item.cap && !can(profile, item.cap)) {
    return (
      <div className="card" style={{ maxWidth: 560 }}>
        <h2>Not available for this demo profile</h2>
        <p className="muted" style={{ marginTop: 8 }}>
          {profile.roleLabel} can&apos;t open {item.label}. Switch demo profile to try it. These restrictions are a demo and run in the browser only.
        </p>
        <Link className="abtn sm" href="/admin">Back to overview</Link>
      </div>
    );
  }
  return <>{children}</>;
}

function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  // The mobile menu remembers the page it was opened on, so navigating closes it.
  const [menuAt, setMenuAt] = useState<string | null>(null);
  const menu = menuAt === pathname;
  const setMenu = (open: boolean) => setMenuAt(open ? pathname : null);
  return (
    <div className="app">
      <Sidebar open={menu} onNavigate={() => setMenu(false)} />
      {menu ? <div className="scrim on side-scrim" onClick={() => setMenu(false)} aria-hidden="true" /> : null}
      <main className="main" id="adm-main">
        <div className="top">
          <div className="top-l">
            <button className="menu-btn" type="button" aria-label="Open menu" aria-expanded={menu} aria-controls="adm-side" onClick={() => setMenu(!menu)}>
              <Icon name="menu" />
            </button>
            <Crumb />
          </div>
          <div className="top-r">
            <BuildingSelect />
            <Search />
            <Bell />
          </div>
        </div>
        <CapabilityGate>
          <Suspense fallback={<div className="boot">Loading…</div>}>
            <div className="view" key={pathname}>{children}</div>
          </Suspense>
        </CapabilityGate>
      </main>
    </div>
  );
}

/** Panel layout: requires a demo profile, otherwise sends the visitor to /admin/login. */
export function PanelShell({ children }: { children: ReactNode }) {
  const snap = useAdminSnapshot();
  const router = useRouter();
  const signedIn = !!snap?.profile;
  useEffect(() => {
    if (snap && !snap.profile) router.replace("/admin/login");
  }, [snap, router]);
  if (!signedIn) return <div className="boot">Redirecting to the demo sign-in…</div>;
  return <Shell>{children}</Shell>;
}
