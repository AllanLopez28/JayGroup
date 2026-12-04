import type { Metadata } from "next";
import { AmenityForm } from "@/components/portal/amenities/AmenityForm";
import { todayIso } from "@/lib/clock";
import { loungeAgreementData } from "@/lib/data/lounge-agreement";
import { portalDemoData } from "@/lib/data/portal-demo";

export const metadata: Metadata = {
  title: "Book a space",
};

export default function ResidentDashboardAmenitiesPage() {
  return (
    <AmenityForm
      buildingName={portalDemoData.building.name}
      unitLabel={portalDemoData.building.unit}
      residentName={portalDemoData.primaryResident.fullName}
      todayDateIso={todayIso("portal")}
      spaces={portalDemoData.spaces.items}
      defaultSpaceId={portalDemoData.spaces.defaultSpaceId}
      defaultDateIso={portalDemoData.spaces.defaultDateIso}
      defaultDurationHours={portalDemoData.spaces.defaultDurationHours}
      defaultStartHour={portalDemoData.spaces.defaultStartHour}
      defaultGuests={portalDemoData.spaces.defaultGuests}
      startHours={portalDemoData.spaces.startHours}
      durations={portalDemoData.spaces.durations}
      guestRanges={portalDemoData.spaces.guestRanges}
      loungeFacts={portalDemoData.spaces.loungeFacts}
      loungeRules={portalDemoData.spaces.loungeRules}
      agreement={loungeAgreementData}
      phone={portalDemoData.buildingTeam.phone}
      phoneHref={portalDemoData.buildingTeam.phoneHref}
    />
  );
}
