import type { Metadata } from "next";
import {
  ExtraKeyForm,
  type ExtraKeyCheckoutBanner,
} from "@/components/portal/ExtraKeyForm";
import { requirePortalPage } from "@/lib/portal/data";
import { syncCheckout } from "@/lib/payments/fulfillment";
import { getPaymentRepository } from "@/lib/payments/repository";
import { getPortalRepository } from "@/lib/portal/repository";

export const metadata: Metadata = {
  title: "Extra key",
};

interface ExtraKeyPageProps {
  searchParams: Promise<{
    type?: string;
    checkout?: string;
    session_id?: string;
    payment?: string;
  }>;
}

export default async function ResidentDashboardExtraKeyPage({
  searchParams,
}: ExtraKeyPageProps) {
  const [{ session, data }, params] = await Promise.all([requirePortalPage(), searchParams]);
  const residentId = session.residentId;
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
      key={params.type}
      initialType={data.keys.types.find((type) => type.id === params.type)?.id}
      keyTypes={data.keys.types}
      feePerKeyCents={data.keys.feePerKeyCents}
      minQty={data.keys.minQty}
      maxQty={data.keys.maxQty}
      requests={requests}
      checkoutBanner={checkoutBanner}
    />
  );
}
