import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { portalDemoData } from "@/lib/data/portal-demo";
import { RENEWAL_DEMO_CONSTANTS } from "@/lib/data/renewals-demo";
import { getRenewalRepository } from "@/lib/renewals";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const offer = await getRenewalRepository().getOffer(portalDemoData.leaseId);
  const visit = offer.signing.visit ?? {
    dateIso: "2027-05-12",
    windowStart: "14:00",
    windowLabel: "2–4 PM",
    phone: "(555) 010-0000",
    language: "English",
    attendeeIds: ["dr", "ar"],
    notes: "",
  };

  const win =
    RENEWAL_DEMO_CONSTANTS.visitWindows.find(
      (w) => w.start === visit.windowStart
    ) ?? RENEWAL_DEMO_CONSTANTS.visitWindows[2];

  const dt = (t: string) =>
    `${visit.dateIso.replace(/-/g, "")}T${t.replace(":", "")}00`;

  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//The Jay Group//Resident Portal//EN",
    "BEGIN:VEVENT",
    `UID:${offer.ref}-visit@jaygroupny.com`,
    "DTSTAMP:20270506T120000Z",
    `DTSTART;TZID=America/New_York:${dt(win.start)}`,
    `DTEND;TZID=America/New_York:${dt(win.end)}`,
    `SUMMARY:Lease renewal signing visit · ${offer.unit}`,
    `LOCATION:${offer.building}, NY`,
    `DESCRIPTION:Ref ${offer.ref}. Everyone signing should be present with photo ID.`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  return new NextResponse(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="lease-renewal-visit.ics"',
      "Cache-Control": "no-store",
    },
  });
}
