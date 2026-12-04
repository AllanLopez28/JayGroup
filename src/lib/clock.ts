const DEMO_PORTAL_TODAY = "2026-12-02";
const DEMO_RENEWAL_TODAY = "2027-05-06";

const nyIsoFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export type ClockScope = "portal" | "renewal";

export function isMockClock(): boolean {
  return process.env.RENEWALS_REPO === "mock";
}

export function todayIso(scope: ClockScope = "portal"): string {
  if (isMockClock()) {
    return scope === "renewal" ? DEMO_RENEWAL_TODAY : DEMO_PORTAL_TODAY;
  }
  return nyIsoFormatter.format(new Date());
}

export function now(scope: ClockScope = "portal"): Date {
  return isoToNoonUtc(todayIso(scope));
}

export function isoToNoonUtc(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12, 0, 0));
}

export function formatDateNY(
  iso: string,
  options: Intl.DateTimeFormatOptions = {
    month: "short",
    day: "numeric",
    year: "numeric",
  }
): string {
  return new Intl.DateTimeFormat("en-US", {
    ...options,
    timeZone: "America/New_York",
  }).format(isoToNoonUtc(iso));
}

export function daysBetweenIso(fromIso: string, toIso: string): number {
  const diffMs = isoToNoonUtc(toIso).getTime() - isoToNoonUtc(fromIso).getTime();
  return Math.round(diffMs / 86_400_000);
}

export function formatMoneyCents(
  cents: number,
  showDecimals = false
): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(cents / 100);
}

export function formatHour24(hour24: number): string {
  const h = hour24 % 24;
  return `${h % 12 || 12}:00 ${h < 12 ? "AM" : "PM"}`;
}
