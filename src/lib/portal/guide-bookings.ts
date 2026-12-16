import { GUIDE_BUILDING, portalUiContent, type PortalSpace } from "@/lib/data/portal-demo";
import { nyLocalToDate } from "@/lib/db/tz";

// The Fleet's welcome guide prices guest access by person, independent of rental duration.
export const FLEET_FOB_CENTS = 5000;
export const guestFees = {
  sauna: { cents: 3500, included: 0 },
  theater: { cents: 1000, included: 3 },
} as const;
export const guideSpaces: readonly PortalSpace[] = [
  {
    id: "move-in-elevator",
    category: "Arrivals",
    name: "Move-in elevator",
    icon: "truck",
    hoursLabel: "9 AM – 5 PM · 48h notice",
    openHour: 9,
    closeHour: 17,
  },
  {
    id: "sauna",
    category: "Visitors & guests",
    name: "Sauna guest passes",
    icon: "sparkles",
    hoursLabel: "6 – 11 AM · 4 – 10 PM",
    openHour: 6,
    closeHour: 22,
    guestFee: guestFees.sauna,
  },
  {
    id: "theater",
    category: "Visitors & guests",
    name: "Theater",
    icon: "video",
    hoursLabel: "By reservation",
    openHour: 0,
    closeHour: 24,
    guestFee: guestFees.theater,
  },
];

export function guideSpace(buildingId: string, id: string) {
  return buildingId === GUIDE_BUILDING ? guideSpaces.find((s) => s.id === id) : undefined;
}

export function bookingOptions(space: PortalSpace) {
  const elevator = space.id === "move-in-elevator";
  const guided = elevator || !!space.guestFee;
  const startHours: readonly number[] =
    elevator || space.id === "sauna"
      ? Array.from({ length: space.closeHour - space.openHour }, (_, i) => i + space.openHour).filter(
          (h) => space.id !== "sauna" || h < 11 || h >= 16,
        )
      : portalUiContent.spaces.startHours;
  const durations: readonly number[] = guided ? [1, 2, 3, 4, 5] : portalUiContent.spaces.durations;
  return { startHours, durations, elevator, guided };
}

export function fitsHours(space: PortalSpace, start: number, duration: number) {
  const end = start + duration;
  return (
    start >= space.openHour && end <= space.closeHour && (space.id !== "sauna" || end <= 11 || start >= 16)
  );
}

export function hasBookingNotice(space: PortalSpace, date: string, start: number, now: Date) {
  const time = nyLocalToDate(`${date}T${String(start).padStart(2, "0")}:00`);
  const notice = space.id === "move-in-elevator" ? 48 * 3600000 : 0;
  return time.getTime() >= now.getTime() + notice;
}

/** Once a guide service starts, the resident can no longer pay or cancel it online. */
export function guideBookingStarted(
  booking: { buildingId?: string; spaceId?: string; eventDateIso?: string; startHour?: number },
  now: Date,
) {
  const { buildingId, spaceId, eventDateIso, startHour } = booking;
  if (!guideSpace(buildingId ?? "", spaceId ?? "") || !eventDateIso || startHour == null) return false;
  return nyLocalToDate(`${eventDateIso}T${String(startHour).padStart(2, "0")}:00`) <= now;
}

export function guestQuote(space: PortalSpace, count: number) {
  const fee = space.guestFee;
  if (!fee || !Number.isInteger(count) || count < (fee.included ? 0 : 1) || count > 30) return null;
  const quantity = Math.max(0, count - fee.included);
  return { quantity, totalCents: quantity * fee.cents };
}

export function describeGuests(space: PortalSpace, value: string) {
  if (space.id === "move-in-elevator") return "Move-in";
  if (!space.guestFee) return value;
  return value + (value === "1" ? " guest" : " guests");
}
