import type { Metadata } from "next";
import {
  AmenityForm,
  type BookingCheckoutBanner,
} from "@/components/portal/amenities/AmenityForm";
import { getSession } from "@/lib/auth/session";
import { todayIso } from "@/lib/clock";
import { loungeAgreementData } from "@/lib/data/lounge-agreement";
import { portalDemoData } from "@/lib/data/portal-demo";
import { getBookingApprovalDays } from "@/lib/env";
import { syncCheckout } from "@/lib/payments/fulfillment";
import { getPaymentRepository } from "@/lib/payments/repository";
import { getPortalRepository } from "@/lib/portal/repository";

export const metadata: Metadata = {
  title: "Book a space",
};

interface AmenitiesPageProps {
  searchParams: Promise<{
    checkout?: string;
    session_id?: string;
    payment?: string;
  }>;
}

export default async function ResidentDashboardAmenitiesPage({
  searchParams,
}: AmenitiesPageProps) {
  const [session, params] = await Promise.all([getSession(), searchParams]);
  const residentId = portalDemoData.primaryResident.id;
  const approvalDays = getBookingApprovalDays();
  const paymentRepo = getPaymentRepository();

  let checkoutBanner: BookingCheckoutBanner | undefined;

  if (session && params.checkout === "success" && params.session_id) {
    const owned = await paymentRepo.getBySession(params.session_id);
    if (
      owned &&
      owned.residentId === residentId &&
      owned.purpose === "space_booking"
    ) {
      const synced = await syncCheckout(params.session_id);
      if (
        synced?.payment.status === "authorized" ||
        synced?.payment.status === "captured"
      ) {
        checkoutBanner = {
          kind: "authorized",
          title: "Card hold placed — awaiting approval",
          detail: `Your reservation request is in. Your card will only be charged if The Fleet approves within ${approvalDays} days.`,
        };
      } else {
        checkoutBanner = {
          kind: "pending",
          title: "Confirming your payment…",
        };
      }
    }
  } else if (session && params.checkout === "cancelled") {
    let requestId: string | undefined;
    if (params.payment) {
      const owned = await paymentRepo.get(params.payment);
      if (
        owned &&
        owned.residentId === residentId &&
        owned.purpose === "space_booking"
      ) {
        requestId = owned.requestId;
      }
    }
    checkoutBanner = {
      kind: "cancelled",
      title:
        "Payment not completed. Your reservation request is saved — you can try again.",
      requestId,
    };
  }

  const bookings = await getPortalRepository().listRequests(
    "booking",
    residentId
  );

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
      approvalDays={approvalDays}
      bookings={bookings}
      checkoutBanner={checkoutBanner}
    />
  );
}
