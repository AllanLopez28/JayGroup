// Demo-clock helpers for the staff panel simulator.
// All datetimes are naive New York local strings ("YYYY-MM-DD" or "YYYY-MM-DDTHH:mm").
// They are parsed with Date.UTC and formatted with timeZone "UTC", so the
// browser time zone never shifts a day (no "-1 d ago" around midnight).

export const DEMO_START_DATE = "2026-12-04";
/** Hour of day used as "now" for countdowns (holds, SLAs). */
export const DEMO_NOW_HOUR = 9;

const DAY_MS = 86_400_000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_LOCAL = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

export function isIsoDate(value: unknown): value is string {
  return typeof value === "string" && ISO_DATE.test(value);
}

export function isIsoLocal(value: unknown): value is string {
  return typeof value === "string" && ISO_LOCAL.test(value);
}

/** Milliseconds for a naive local date or datetime (dates resolve to noon). */
export function toMs(value: string): number {
  const [datePart, timePart] = value.split("T");
  const [y, m, d] = datePart.split("-").map(Number);
  if (!timePart) {
    return Date.UTC(y, (m || 1) - 1, d || 1, 12, 0, 0);
  }
  const [hh, mm] = timePart.split(":").map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0);
}

function fromMs(ms: number): Date {
  return new Date(ms);
}

export function isoFromMs(ms: number): string {
  const d = fromMs(ms);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

export function addDays(iso: string, days: number): string {
  return isoFromMs(toMs(iso.slice(0, 10)) + days * DAY_MS);
}

/** Whole days from `fromIso` to `toIso` (dates only, computed at noon). */
export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((toMs(toIso.slice(0, 10)) - toMs(fromIso.slice(0, 10))) / DAY_MS);
}

export function hoursBetween(fromLocal: string, toLocal: string): number {
  return Math.round((toMs(toLocal) - toMs(fromLocal)) / 3_600_000);
}

export function weekday(iso: string): number {
  return fromMs(toMs(iso.slice(0, 10))).getUTCDay();
}

export function isWeekend(iso: string): boolean {
  const d = weekday(iso);
  return d === 0 || d === 6;
}

/** Adds business days (Mon–Fri), skipping weekends. Holidays are not modelled. */
export function addBusinessDays(iso: string, days: number): string {
  let cur = iso.slice(0, 10);
  let left = days;
  while (left > 0) {
    cur = addDays(cur, 1);
    if (!isWeekend(cur)) {
      left -= 1;
    }
  }
  return cur;
}

/** Business days elapsed between two dates (exclusive start, inclusive end). */
export function businessDaysBetween(fromIso: string, toIso: string): number {
  if (toMs(toIso.slice(0, 10)) <= toMs(fromIso.slice(0, 10))) {
    return 0;
  }
  let cur = fromIso.slice(0, 10);
  let count = 0;
  while (cur < toIso.slice(0, 10)) {
    cur = addDays(cur, 1);
    if (!isWeekend(cur)) {
      count += 1;
    }
  }
  return count;
}

export function nowLocal(todayIso: string): string {
  return `${todayIso}T${String(DEMO_NOW_HOUR).padStart(2, "0")}:00`;
}

/** Timestamp for a new event: the demo date plus the real wall-clock time. */
export function stampLocal(todayIso: string, real: Date = new Date()): string {
  const hh = String(real.getHours()).padStart(2, "0");
  const mm = String(real.getMinutes()).padStart(2, "0");
  return `${todayIso}T${hh}:${mm}`;
}

export function periodOf(iso: string): string {
  return iso.slice(0, 7);
}

export function addMonths(period: string, months: number): string {
  const [y, m] = period.split("-").map(Number);
  const total = y * 12 + (m - 1) + months;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function formatter(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = JSON.stringify(options);
  let f = fmtCache.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" });
    fmtCache.set(key, f);
  }
  return f;
}

export function fmtDate(
  value: string,
  options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" }
): string {
  return formatter(options).format(fromMs(toMs(value.length > 10 ? value.slice(0, 10) : value)));
}

export function fmtShort(value: string): string {
  return fmtDate(value, { month: "short", day: "numeric" });
}

export function fmtStamp(value: string): string {
  if (!isIsoLocal(value)) {
    return fmtShort(value);
  }
  const time = formatter({ hour: "numeric", minute: "2-digit" }).format(fromMs(toMs(value)));
  return `${fmtShort(value)}, ${time}`;
}

export function fmtPeriod(period: string): string {
  return fmtDate(`${period}-01`, { month: "long", year: "numeric" });
}

export function fmtHour(hour24: number): string {
  const h = hour24 % 12 || 12;
  return `${h} ${hour24 < 12 || hour24 === 24 ? "AM" : "PM"}`;
}

export function fmtLongDay(iso: string): string {
  return fmtDate(iso, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
}
