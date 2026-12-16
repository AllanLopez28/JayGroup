"use client";
import Image from "next/image";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useToast } from "@/components/sections/resident-portal/dashboard/ToastProvider";
import { PrimeIcon } from "@/components/ui/PrimeIcon";
import { HOURS, fmt, nyNow, statusFor } from "./hours";

export function GuideHeader({ unit }: { unit: string }) {
  const now = useClock();
  const open =
    now && HOURS.filter((hour) => !("always" in hour) && statusFor(hour, now).cls === "is-open").length;
  return (
    <>
      <header className="rp-gd-head">
        <div>
          <p className="rp-eyebrow">Building guide</p>
          <h1 id="rp-gd-h1" tabIndex={-1}>
            Living at <em>The Fleet.</em>
          </h1>
        </div>
        <div className="rp-gd-head-r">
          <span className="rp-amen-unit">The Fleet · {unit}</span>
          <button type="button" className="rp-btn is-ghost is-sm" onClick={() => window.print()}>
            <span>Print guide</span>
            <PrimeIcon icon="print" />
          </button>
        </div>
      </header>

      <section className="rp-gd-hero" aria-label="The Fleet building information">
        <Image
          src="/images/buildings/the-fleet-h.webp"
          alt=""
          fill
          priority
          sizes="(max-width:960px) 100vw, 75vw"
        />
        <div className="rp-gd-hero-scrim" aria-hidden="true"></div>
        <div className="rp-gd-hero-in">
          <div className="rp-chips2">
            <span>283 Willoughby St</span>
            <span>165 Willoughby St</span>
            <span>163 Willoughby St</span>
            <span>106 Fleet Pl</span>
            <span>104 Fleet Pl</span>
            <span className="is-gold">Est. 2026</span>
          </div>
          <div className="rp-tiles">
            <a href="#contacts" className="rp-tile">
              <PrimeIcon icon="user" />
              <b>Front desk</b>
              <span>Open 24 hours · 165 Willoughby main lobby</span>
            </a>
            <a href="#contacts" className="rp-tile">
              <PrimeIcon icon="box" />
              <b>Packages</b>
              <span>Daily 8 AM – 9 PM · 283 Flatbush Ave, 1st floor</span>
            </a>
            <a href="#essentials" className="rp-tile">
              <PrimeIcon icon="wifi" />
              <b>Building Wi-Fi</b>
              <span>Network “The Fleet” · password in Essentials</span>
            </a>
            <a href="#hours" className="rp-tile">
              <PrimeIcon icon="clock" />
              <b>Amenity hours</b>
              <span id="rp-gd-tile-open">
                {open === null
                  ? "See what’s open right now"
                  : open
                    ? open + " timed amenit" + (open === 1 ? "y" : "ies") + " open now · most others 24h"
                    : "Timed amenities closed now · most others 24h"}
              </span>
            </a>
          </div>
        </div>
      </section>
    </>
  );
}

function subscribeClock(refresh: () => void) {
  const id = window.setInterval(refresh, 10000);
  document.addEventListener("visibilitychange", refresh);
  return () => {
    window.clearInterval(id);
    document.removeEventListener("visibilitychange", refresh);
  };
}
function useClock() {
  const minute = useSyncExternalStore(
    subscribeClock,
    () => Math.floor(Date.now() / 60000),
    () => null,
  );
  return minute === null ? null : nyNow(new Date(minute * 60000));
}

export function AmenityHours() {
  const now = useClock();
  return (
    <section className="rp-gd-sec" id="hours" aria-labelledby="hours-t">
      <div className="rp-gd-sec-head">
        <div>
          <p className="rp-lbl">Arrivals &amp; amenities</p>
          <h2 id="hours-t">Amenity hours</h2>
          <p>Status updates live, in New York time. All amenities not listed are open 24 hours.</p>
        </div>
        <span className="rp-gd-hours-meta">
          <span className="rp-gd-live" aria-hidden="true" />
          Now <b>{now ? now.weekday + " · " + fmt(now.min) : "—"}</b>
        </span>
      </div>
      <ul className="rp-gd-hours">
        {HOURS.map((a) => {
          const status = now && statusFor(a, now);
          return (
            <li key={a.name}>
              <span className="rp-gd-ic">
                <PrimeIcon icon={a.icon} />
              </span>
              <div>
                <b>{a.name}</b>
                <small>{a.where}</small>
              </div>
              <div className="rp-gd-time">
                {a.time}
                {a.note && <small>{a.note}</small>}
              </div>
              {status && <span className={"rp-gd-status " + status.cls}>{status.txt}</span>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const sections = [
  ["essentials", "Essentials", "home"],
  ["hours", "Amenity hours", "clock"],
  ["floors", "Floor directory", "building"],
  ["rules", "House rules", "list-check"],
  ["help", "What to do if…", "question-circle"],
  ["contacts", "Contacts", "phone"],
];

export function GuideTabs() {
  const nav = useRef<HTMLElement>(null);
  const [active, setActive] = useState("");
  useEffect(() => {
    const tabs = nav.current!;
    const targets = sections.map(([id]) => document.getElementById(id)!);
    function update() {
      let id = "";
      for (const section of targets) if (section.getBoundingClientRect().top <= 120) id = section.id;
      if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) id = "contacts";
      setActive(id);
      tabs.classList.toggle("is-stuck", tabs.getBoundingClientRect().top <= 0.5);
    }
    const observer = new ResizeObserver(update);
    observer.observe(tabs.parentElement!);
    window.addEventListener("scroll", update, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", update);
    };
  }, []);
  useEffect(() => {
    const link = nav.current?.querySelector<HTMLElement>('a[aria-current="true"]');
    const strip = nav.current?.querySelector("ul");
    if (link && strip)
      strip.scrollLeft +=
        link.getBoundingClientRect().left -
        strip.getBoundingClientRect().left +
        (link.offsetWidth - strip.clientWidth) / 2;
  }, [active]);
  return (
    <nav className="rp-gd-tabs" ref={nav} aria-label="Guide sections">
      <ul>
        {sections.map(([id, name, icon]) => (
          <li key={id}>
            <a href={"#" + id} aria-current={active === id}>
              <PrimeIcon icon={icon} />
              {name}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function WifiCard({ password }: { password?: string }) {
  const { showToast } = useToast();
  const [visible, setVisible] = useState(false);
  function copyButton(value: string, label: string) {
    return (
      <button
        type="button"
        className="rp-gd-iconbtn"
        aria-label={"Copy " + label.toLowerCase()}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            showToast(label + " copied");
          } catch {
            showToast("Copy unavailable. Select the text to copy it manually.");
          }
        }}
      >
        <PrimeIcon icon="copy" />
      </button>
    );
  }
  return (
    <article className="rp-gd-card rp-gd-wifi" aria-labelledby="wifi-t">
      <span className="rp-att-ic">
        <PrimeIcon icon="wifi" />
      </span>
      <p className="rp-lbl">Building Wi-Fi</p>
      <h3 id="wifi-t">Connect in common areas</h3>
      <p>Use these details anywhere in the lobby and amenity spaces.</p>
      <div className="rp-gd-cred">
        <div className="rp-gd-cred-row">
          <div>
            <small>Network (SSID)</small>
            <b>The Fleet</b>
          </div>
          {copyButton("The Fleet", "Network name")}
        </div>
        <div className="rp-gd-cred-row">
          <div>
            <small>Password</small>
            <b>
              {password ? visible ? password : "••••••••••••" : <a href="#contacts">Ask the front desk</a>}
            </b>
          </div>
          {password && (
            <div className="rp-gd-iconbtns">
              <button
                type="button"
                className="rp-gd-iconbtn"
                aria-label={visible ? "Hide password" : "Show password"}
                aria-pressed={visible}
                onClick={() => setVisible(!visible)}
              >
                <PrimeIcon icon={visible ? "eye-slash" : "eye"} />
              </button>
              {copyButton(password, "Password")}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
