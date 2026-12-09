// Date helpers shared by server and client. Business dates are New York dates. In demo
// mode "today" comes from the shared demo clock (settings.demo_clock, see
// src/lib/demo-clock.ts); this module only knows the real New York date.

const nyIsoFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Real New York date (YYYY-MM-DD). Server code should use getToday() instead. */
export function realTodayIso(): string {
  return nyIsoFormatter.format(new Date());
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
