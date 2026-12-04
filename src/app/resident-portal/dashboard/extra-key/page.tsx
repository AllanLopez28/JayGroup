import type { Metadata } from "next";
import {
  ExtraKeyForm,
  type ExtraKeyCheckoutBanner,
} from "@/components/portal/ExtraKeyForm";
import { getSession } from "@/lib/auth/session";
import { portalDemoData } from "@/lib/data/portal-demo";
import { syncCheckout } from "@/lib/payments/fulfillment";
import { getPaymentRepository } from "@/lib/payments/repository";
import { getPortalRepository } from "@/lib/portal/repository";

export const metadata: Metadata = {
  title: "Extra key",
};

interface ExtraKeyPageProps {
  searchParams: Promise<{
    checkout?: string;
    session_id?: string;
    payment?: string;
  }>;
}

export default async function ResidentDashboardExtraKeyPage({
  searchParams,
}: ExtraKeyPageProps) {
  const [session, params] = await Promise.all([getSession(), searchParams]);
  const residentId = portalDemoData.primaryResident.id;
  const paymentRepo = getPaymentRepository();

  let checkoutBanner: ExtraKeyCheckoutBanner | undefined;

  if (session && params.checkout === "success" && params.session_id) {
    const owned = await paymentRepo.getBySession(params.session_id);
    if (
      owned &&
      owned.residentId === residentId &&
      owned.purpose === "extra_key"
    ) {
      const synced = await syncCheckout(params.session_id);
      if (synced?.payment.status === "paid") {
        checkoutBanner = {
          kind: "paid",
          title: "Payment received — your key request is in.",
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
        owned.purpose === "extra_key"
      ) {
        requestId = owned.requestId;
      }
    }
    checkoutBanner = {
      kind: "cancelled",
      title:
        "Payment not completed. Your request is saved — you can try again.",
      requestId,
    };
  }

  const requests = await getPortalRepository().listRequests("key", residentId);

  return (
    <ExtraKeyForm
      keyTypes={portalDemoData.keys.types}
      feePerKeyCents={portalDemoData.keys.feePerKeyCents}
      minQty={portalDemoData.keys.minQty}
      maxQty={portalDemoData.keys.maxQty}
      requests={requests}
      checkoutBanner={checkoutBanner}
    />
  );
}
