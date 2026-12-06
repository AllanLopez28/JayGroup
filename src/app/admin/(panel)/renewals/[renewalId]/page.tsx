import { RenewalDetailView } from "@/components/admin/views/RenewalsViews";

export default async function Page({ params }: { params: Promise<{ renewalId: string }> }) {
  const { renewalId } = await params;
  return <RenewalDetailView renewalId={decodeURIComponent(renewalId)} />;
}
