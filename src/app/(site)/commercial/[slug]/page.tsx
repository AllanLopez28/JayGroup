import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CommercialDetail } from "@/components/sections/retail/CommercialDetail";
import { getCommercialBuilding, retail } from "@/lib/data/retail";

type CommercialPageProps = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return retail.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: CommercialPageProps): Promise<Metadata> {
  const { slug } = await params;
  const building = getCommercialBuilding(slug);
  if (!building) notFound();

  const { name, description, heroImage } = building;
  return {
    metadataBase: process.env.APP_URL ? new URL(process.env.APP_URL) : undefined,
    title: name,
    description,
    openGraph: { title: name, description, images: [{ url: heroImage.src, alt: heroImage.alt }] },
  };
}

export default async function CommercialPage({ params }: CommercialPageProps) {
  const building = getCommercialBuilding((await params).slug);
  if (!building) notFound();
  return <CommercialDetail building={building} />;
}
