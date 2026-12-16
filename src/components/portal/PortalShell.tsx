"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { signOutAction } from "@/app/resident-portal/login/actions";
import { PortalDemoPanel } from "@/components/portal/PortalDemoPanel";
import { PortalIcon } from "@/components/portal/icons/PortalIcons";
import { ToastProvider } from "@/components/sections/resident-portal/dashboard/ToastProvider";
import type { PortalNavEntry } from "@/lib/data/portal-demo";
import type { PaymentsMode } from "@/lib/env";
import type { PaymentRecord } from "@/lib/payments/types";
import type { PortalNotificationItem } from "@/lib/portal/notifications";
import type { RenewalStage } from "@/lib/renewals/types";

export interface PortalShellProps {
  logo: {
    src: string;
    width: number;
    height: number;
    alt: string;
  };
  navItems: readonly PortalNavEntry[];
  renewalNeedsAttention: boolean;
  readyKeysCount?: number;
  renewalStage: RenewalStage;
  demoPanelEnabled: boolean;
  demoPayments?: readonly PaymentRecord[];
  paymentsMode?: PaymentsMode;
  buildingTeam: {
    phone: string;
    email: string;
    manageGoUrl: string;
  };
  resident: {
    fullName: string;
    initials: string;
  };
  notificationItems: readonly PortalNotificationItem[];
  children: ReactNode;
}

export function PortalShell({
  logo,
  navItems,
  renewalNeedsAttention,
  readyKeysCount = 0,
  renewalStage,
  demoPanelEnabled,
  demoPayments = [],
  paymentsMode = "mock",
  buildingTeam,
  resident,
  notificationItems,
  children,
}: PortalShellProps) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [popOpen, setPopOpen] = useState(false);

  const sideRef = useRef<HTMLElement>(null);
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const bellRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const prevPathRef = useRef(pathname);

  const activeNav =
    navItems.find((item) => item.href === pathname) ?? navItems[0];

  // On route change: close drawer & popover, focus h1, scroll to top
  useEffect(() => {
    if (prevPathRef.current === pathname) {
      return;
    }
    prevPathRef.current = pathname;
    const raf = window.requestAnimationFrame(() => {
      setDrawerOpen(false);
      setPopOpen(false);
      const h1 = document.querySelector<HTMLElement>(".rp-main h1");
      if (h1) {
        h1.tabIndex = -1;
        h1.focus({ preventScroll: true });
      }
      const reduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [pathname]);

  // Mobile drawer: lock body scroll, trap focus, close on Escape
  useEffect(() => {
    if (!drawerOpen) {
      document.body.style.overflow = "";
      return;
    }
    document.body.style.overflow = "hidden";
    const side = sideRef.current;
    const focusables = side?.querySelectorAll<HTMLElement>(
      'a[href], button:not(:disabled), [tabindex]:not([tabindex="-1"])'
    );
    focusables?.[0]?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDrawerOpen(false);
        menuBtnRef.current?.focus();
        return;
      }
      if (event.key === "Tab" && focusables && focusables.length > 0) {
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [drawerOpen]);

  // Notification popover: close on outside click or Escape
  useEffect(() => {
    if (!popOpen) {
      return;
    }
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        !popRef.current?.contains(target) &&
        !bellRef.current?.contains(target)
      ) {
        setPopOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPopOpen(false);
        bellRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [popOpen]);

  const unreadCount = notificationItems.length;

  return (
    <ToastProvider>
      <div className={`rp-root ${drawerOpen ? "is-nav-open" : ""}`.trim()}>
        {demoPanelEnabled && (
          <PortalDemoPanel
            currentStage={renewalStage}
            payments={demoPayments}
            paymentsMode={paymentsMode}
          />
        )}

        <div
          className="rp-scrim"
          aria-hidden="true"
          onClick={() => {
            setDrawerOpen(false);
            menuBtnRef.current?.focus();
          }}
        />

        <div className="rp-app">
          <aside
            ref={sideRef}
            id="rp-side"
            className="rp-side"
            aria-label="Resident Portal"
          >
            <Link
              href="/resident-portal/dashboard"
              className="rp-brand"
              aria-label="The Jay Group, Resident Portal home"
            >
              <Image
                src={logo.src}
                width={logo.width}
                height={logo.height}
                alt={logo.alt}
                className="h-auto w-[118px]"
              />
            </Link>

            <nav aria-labelledby="rp-nav-title">
              <h2 id="rp-nav-title" className="rp-side-heading">
                RESIDENT PORTAL
              </h2>
              <ul className="rp-nav">
                {navItems.map((item) => {
                  const isActive = item.href === pathname;
                  const showRenewalBadge =
                    item.id === "renewal" && renewalNeedsAttention;
                  const showKeyReadyBadge =
                    item.id === "keys" && readyKeysCount > 0;
                  return (
                    <li key={item.id}>
                      <Link
                        href={item.href}
                        aria-current={isActive ? "page" : undefined}
                        onClick={() => setDrawerOpen(false)}
                      >
                        <PortalIcon name={item.icon} size={17} />
                        <span>{item.label}</span>
                        {item.id === "guide" && <span className="rp-nav-new">New</span>}
                        {showRenewalBadge && (
                          <span className="rp-nav-badge">
                            <span className="sr-only">needs attention </span>1
                          </span>
                        )}
                        {showKeyReadyBadge && (
                          <span className="rp-nav-badge">
                            <span className="sr-only">ready for pickup </span>
                            {readyKeysCount}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>

            <div className="rp-team">
              <h3>BUILDING TEAM</h3>
              <p>{buildingTeam.phone}</p>
              <p>{buildingTeam.email}</p>
              <a
                href={buildingTeam.manageGoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="rp-pillbtn"
              >
                <span>PAY IN MANAGEGO</span>
                <i aria-hidden="true">→</i>
              </a>
              <form action={signOutAction}>
                <button type="submit" className="rp-signout">
                  SIGN OUT
                </button>
              </form>
            </div>
          </aside>

          <main className="rp-main">
            <div className="rp-top">
              <div className="rp-row" style={{ gap: 12 }}>
                <button
                  ref={menuBtnRef}
                  type="button"
                  className="rp-menu-btn"
                  aria-label={drawerOpen ? "Close menu" : "Open menu"}
                  aria-controls="rp-side"
                  aria-expanded={drawerOpen}
                  onClick={() => setDrawerOpen((v) => !v)}
                >
                  <PortalIcon name="menu" size={20} />
                </button>
                <div className="rp-crumb">
                  Resident Portal / <b>{activeNav.label}</b>
                </div>
              </div>

              <div className="rp-top-r">
                <button
                  ref={bellRef}
                  type="button"
                  className="rp-bell"
                  aria-label={
                    unreadCount > 0
                      ? `Notifications, ${unreadCount} new`
                      : "Notifications"
                  }
                  aria-expanded={popOpen}
                  aria-controls="rp-notifications-pop"
                  onClick={() => setPopOpen((v) => !v)}
                >
                  <PortalIcon name="bell" size={18} />
                  {unreadCount > 0 && (
                    <span className="rp-bell-dot" aria-hidden="true" />
                  )}
                </button>

                <div className="rp-user">
                  <span aria-hidden="true">{resident.initials}</span>
                  <b>{resident.fullName}</b>
                </div>

                {popOpen && (
                  <div
                    ref={popRef}
                    id="rp-notifications-pop"
                    className="rp-pop"
                    role="region"
                    aria-label="Notifications"
                  >
                    <h3>Notifications</h3>
                    {unreadCount > 0 ? (
                      notificationItems.map((item) => (
                        <Link
                          key={item.id}
                          href={item.href}
                          onClick={() => setPopOpen(false)}
                        >
                          <b>{item.title}</b>
                          <span>{item.description}</span>
                        </Link>
                      ))
                    ) : (
                      <p>You&apos;re all caught up.</p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {children}
          </main>
        </div>
      </div>
    </ToastProvider>
  );
}
