import { notFound } from "next/navigation";
import { CommercialDetail } from "@/components/sections/retail/CommercialDetail";
import { getCommercialBuilding } from "@/lib/data/retail";

export default async function CommercialOverlayPage({ params }: { params: Promise<{ slug: string }> }) {
  const building = getCommercialBuilding((await params).slug);
  if (!building) notFound();
  return <CommercialDetail building={building} overlay />;
}
