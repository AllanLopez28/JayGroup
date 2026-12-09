import { notFound } from "next/navigation";
import { SpaceDetail } from "@/components/sections/retail/SpaceDetail";
import { getCommercialSpace } from "@/lib/data/retail";

export default async function CommercialSpaceOverlay({ params }: { params: Promise<{ slug: string; space: string }> }) {
  const { slug, space } = await params;
  const entry = getCommercialSpace(slug, space);
  if (!entry) notFound();
  return <SpaceDetail {...entry} overlay />;
}
