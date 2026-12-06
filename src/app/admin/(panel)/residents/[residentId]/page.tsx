import { ResidentFileView } from "@/components/admin/views/ResidentFileView";

export default async function ResidentPage({ params }: { params: Promise<{ residentId: string }> }) {
  const { residentId } = await params;
  return <ResidentFileView residentId={decodeURIComponent(residentId)} />;
}
