import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SpaceDetail } from "@/components/sections/retail/SpaceDetail";
import { describeSpace, getCommercialSpace, retail, spaceMosaicPhotos } from "@/lib/data/retail";

type PageProps = { params: Promise<{ slug: string; space: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return retail.flatMap(({ slug, spaces }) => spaces.map((space) => ({ slug, space: space.slug })));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug, space: spaceSlug } = await params;
  const entry = getCommercialSpace(slug, spaceSlug);
  if (!entry) notFound();
  const { building, space } = entry;
  const title = `${space.name} · ${building.name}`;
  const description = describeSpace(space, building);
  const [photo] = spaceMosaicPhotos(building, space);
  return {
    metadataBase: process.env.APP_URL ? new URL(process.env.APP_URL) : undefined,
    title,
    description,
    openGraph: { title, description, images: [{ url: photo.src, alt: photo.alt }] },
  };
}

export default async function CommercialSpacePage({ params }: PageProps) {
  const { slug, space } = await params;
  const entry = getCommercialSpace(slug, space);
  if (!entry) notFound();
  return <SpaceDetail {...entry} />;
}
