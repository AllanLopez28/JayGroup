import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { MockCheckoutClient } from "@/components/portal/MockCheckoutClient";
import { getSession } from "@/lib/auth/session";
import { portalDemoData } from "@/lib/data/portal-demo";
import { getPaymentsMode } from "@/lib/env";
import { getMockCheckoutSession } from "@/lib/payments/mock-gateway";
import { getPaymentRepository } from "@/lib/payments/repository";

export const metadata: Metadata = {
  title: "Test checkout",
};

interface MockCheckoutPageProps {
  searchParams: Promise<{ session?: string }>;
}

export default async function ResidentMockCheckoutPage({
  searchParams,
}: MockCheckoutPageProps) {
  if (getPaymentsMode() !== "mock") {
    notFound();
  }

  const [session, params] = await Promise.all([getSession(), searchParams]);
  if (!session) {
    redirect("/resident-portal/login");
  }

  const sessionId = params.session;
  if (!sessionId) {
    notFound();
  }

  const residentId = portalDemoData.primaryResident.id;
  const payment = await getPaymentRepository().getBySession(sessionId);
  const mockSession = getMockCheckoutSession(sessionId);

  if (!payment || !mockSession || payment.residentId !== residentId) {
    notFound();
  }

  return (
    <MockCheckoutClient
      sessionId={mockSession.sessionId}
      purpose={mockSession.purpose}
      manualCapture={mockSession.manualCapture}
      unitLabel={mockSession.unitLabel}
      amountCents={mockSession.amountCents}
      lineItems={mockSession.lineItems}
    />
  );
}
