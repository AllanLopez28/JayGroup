type Schedule = {
  name: string;
  icon: string;
  where: string;
  time: string;
  note?: string;
} & (
  | { win: [number, number][]; summerOnly?: boolean }
  | { always: true }
  | { reserveOnly: true }
  | { seasonalOnly: true }
);
// Windows are [startMinutes, endMinutes] in NY time; end > 1440 means past midnight.
export const HOURS: Schedule[] = [
  { name: "3rd Floor Roof Deck", icon: "sun", where: "3rd floor", time: "8 AM – 9 PM", win: [[480, 1260]] },
  {
    name: "Roof Top",
    icon: "sun",
    where: "Roof",
    time: "6 AM – 1 AM",
    note: "Summer season",
    win: [[360, 1500]],
    summerOnly: true,
  },
  {
    name: "Sauna",
    icon: "sparkles",
    where: "Cellar · Spa",
    time: "6 – 11 AM · 4 – 10 PM",
    note: "Guests $35 per person",
    win: [
      [360, 660],
      [960, 1320],
    ],
  },
  {
    name: "Pickleball Court",
    icon: "trophy",
    where: "3rd floor · outdoor",
    time: "8 AM – 9 PM",
    note: "By reservation via ManageGo",
    win: [[480, 1260]],
  },
  {
    name: "Theater",
    icon: "video",
    where: "Cellar · Media room",
    time: "By reservation",
    note: "First 3 guests free · $10 each after",
    reserveOnly: true,
  },
  {
    name: "Party Room",
    icon: "gift",
    where: "2nd floor",
    time: "By reservation",
    note: "Reserve via ManageGo",
    reserveOnly: true,
  },
  {
    name: "Pool & Jacuzzi",
    icon: "cloud",
    where: "Roof",
    time: "Seasonal",
    note: "Hours announced each season",
    seasonalOnly: true,
  },
  {
    name: "All other amenities",
    icon: "building",
    where: "Fitness, lounge, co-working and more",
    time: "Open 24 hours",
    always: true,
  },
];

export function nyNow(date: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    hour: "numeric",
    minute: "numeric",
    hourCycle: "h23",
    weekday: "short",
    month: "numeric",
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value;
  return {
    min: Number(get("hour")) * 60 + Number(get("minute")),
    month: Number(get("month")),
    weekday: get("weekday"),
  };
}
export const fmt = (m: number) => {
  m = ((m % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60),
    mm = m % 60,
    ap = h < 12 ? "AM" : "PM",
    h12 = h % 12 || 12;
  return mm ? `${h12}:${String(mm).padStart(2, "0")} ${ap}` : `${h12} ${ap}`;
};
export function statusFor(a: Schedule, now: ReturnType<typeof nyNow>) {
  if ("always" in a) return { cls: "is-open", txt: "Open 24 hours" };
  if ("seasonalOnly" in a) return { cls: "is-season", txt: "Seasonal" };
  if ("reserveOnly" in a) return { cls: "is-reserve", txt: a.name === "Theater" ? "Book a space" : "Reserve in ManageGo" };
  if (a.summerOnly && (now.month < 6 || now.month > 9)) return { cls: "is-season", txt: "Off-season" };
  for (const [s, e] of a.win) {
    const inWin = (now.min >= s && now.min < e) || (e > 1440 && now.min < e - 1440);
    if (inWin) return { cls: "is-open", txt: `Open · until ${fmt(e)}` };
  }
  const next =
    a.win
      .map(([s]) => s)
      .sort((x, y) => x - y)
      .find((s) => s > now.min) ?? a.win[0][0];
  return { cls: "is-closed", txt: `Closed · opens ${fmt(next)}` };
}
