import { permanentRedirect } from "next/navigation";
import { commercialHref, retail } from "@/lib/data/retail";

// Building pages became blocks on /commercial; old links land on the matching block.
export function generateStaticParams() {
  return retail.map(({ slug }) => ({ slug }));
}

export default async function CommercialBuildingRedirect({ params }: { params: Promise<{ slug: string }> }) {
  permanentRedirect(commercialHref((await params).slug));
}
