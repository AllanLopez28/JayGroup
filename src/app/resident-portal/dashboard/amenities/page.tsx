import type { Metadata } from "next";
import {
  AmenityForm,
  type BookingCheckoutBanner,
} from "@/components/portal/amenities/AmenityForm";

import { loungeAgreementData } from "@/lib/data/lounge-agreement";
import { requirePortalPage } from "@/lib/portal/data";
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
  const [{ session, data }, params] = await Promise.all([requirePortalPage(), searchParams]);
  const residentId = session.residentId;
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
      buildingName={data.building.name}
      unitLabel={data.building.unit}
      residentName={data.primaryResident.fullName}
      todayDateIso={data.todayIso}
      spaces={data.spaces.items}
      defaultSpaceId={data.spaces.defaultSpaceId}
      defaultDateIso={data.spaces.defaultDateIso}
      defaultDurationHours={data.spaces.defaultDurationHours}
      defaultStartHour={data.spaces.defaultStartHour}
      defaultGuests={data.spaces.defaultGuests}
      startHours={data.spaces.startHours}
      durations={data.spaces.durations}
      guestRanges={data.spaces.guestRanges}
      loungeFacts={data.spaces.loungeFacts}
      loungeRules={data.spaces.loungeRules}
      agreement={loungeAgreementData}
      phone={data.buildingTeam.phone}
      phoneHref={data.buildingTeam.phoneHref}
      approvalDays={approvalDays}
      bookings={bookings}
      checkoutBanner={checkoutBanner}
    />
  );
}
