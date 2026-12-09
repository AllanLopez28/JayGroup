// America/New_York conversions between naive local strings ("YYYY-MM-DD" or
// "YYYY-MM-DDTHH:mm", as the admin simulator uses) and real instants (timestamptz).

const TZ = "America/New_York";

const partsFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: TZ,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

function nyParts(d: Date): { y: number; m: number; d: number; hh: number; mm: number; ss: number } {
  const p: Record<string, string> = {};
  for (const x of partsFmt.formatToParts(d)) p[x.type] = x.value;
  return { y: +p.year, m: +p.month, d: +p.day, hh: +p.hour % 24, mm: +p.minute, ss: +p.second };
}

/** Offset of New York from UTC at instant `ms`, in ms (negative). */
function offsetAt(ms: number): number {
  const p = nyParts(new Date(ms));
  return Date.UTC(p.y, p.m - 1, p.d, p.hh, p.mm, p.ss) - Math.floor(ms / 1000) * 1000;
}

/** Naive New York wall time → instant. Date-only values resolve to noon. */
export function nyLocalToDate(local: string): Date {
  const [datePart, timePart] = local.split("T");
  const [y, m, d] = datePart.split("-").map(Number);
  const [hh, mm] = timePart ? timePart.split(":").map(Number) : [12, 0];
  const guess = Date.UTC(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0);
  let ms = guess - offsetAt(guess);
  // Second pass settles DST transitions.
  ms = guess - offsetAt(ms);
  return new Date(ms);
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Instant → "YYYY-MM-DDTHH:mm" in New York. */
export function dateToNyLocal(d: Date): string {
  const p = nyParts(d);
  return `${p.y}-${pad(p.m)}-${pad(p.d)}T${pad(p.hh)}:${pad(p.mm)}`;
}

/** Instant → "YYYY-MM-DD" in New York. */
export function dateToNyDate(d: Date): string {
  return dateToNyLocal(d).slice(0, 10);
}

/** Accepts an ISO instant ("…Z" / with offset) or a naive New York local string. */
export function parseStamp(value: string): Date {
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(value)) {
    return new Date(value);
  }
  return nyLocalToDate(value);
}

/** Demo "now": the demo date with the real New York time of day. */
export function demoNow(todayIso: string, real: Date = new Date()): Date {
  const p = nyParts(real);
  return nyLocalToDate(`${todayIso}T${pad(p.hh)}:${pad(p.mm)}`);
}

/** Real New York time of day as "HH:mm". */
export function nyTimeOfDay(real: Date = new Date()): string {
  const p = nyParts(real);
  return `${pad(p.hh)}:${pad(p.mm)}`;
}
