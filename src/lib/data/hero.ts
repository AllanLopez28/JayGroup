import { getBuildingById } from "@/lib/data/buildings";
import { siteConfig } from "@/lib/data/site";
import type { HeroClip, NavItem } from "@/lib/types";

// Each slide is one photo plus one title texture; the shader binds the visible ones to its slots.
export const facadeSlides = [
  { buildingId: "inwood", name: "Inwood", src: "/images/hero/inwood-2.webp" },
  {
    buildingId: "1889-atlantic",
    name: "1889 Atlantic",
    src: "/images/hero/1889-atlantic-2.webp",
  },
  {
    buildingId: "the-fleet",
    name: "The Fleet",
    src: "/images/hero/thefleet-2.webp",
  },
  {
    buildingId: "99-fleet",
    name: "99 Fleet",
    src: "/images/hero/99fleet-2.webp",
  },
  {
    buildingId: "sunrose",
    name: "Sunrose",
    src: "/images/hero/sunrose.webp",
  },
].map((slide) => {
  const building = getBuildingById(slide.buildingId);
  if (!building) throw new Error(`Unknown hero building: ${slide.buildingId}`);
  return { ...slide, full: building.name };
});

export const heroClips: HeroClip[] = [
  {
    id: "the-fleet-01",
    src: "/videos/the-fleet-brooklyn.mp4",
    mobileSrc: "/videos/the-fleet-brooklyn-mobile.mp4",
    buildingId: "the-fleet",
  },
  {
    id: "99-fleet-01",
    src: "/videos/99-fleet-pl.mp4",
    buildingId: "99-fleet",
  },
  {
    id: "sunrose-01",
    src: "/videos/sunrose-tower.mp4",
    mobileSrc: "/videos/sunrose-tower-mobile.mp4",
    buildingId: "sunrose",
  },
  {
    id: "dome-01",
    src: "/videos/the-dome.mp4",
    mobileSrc: "/videos/the-dome-mobile.mp4",
    buildingId: "dome",
  },
  {
    id: "inwood-01",
    src: "/videos/inwood-living.mp4",
    mobileSrc: "/videos/inwood-living-mobile.mp4",
    buildingId: "inwood",
  },
];

export const heroContent = {
  headline: {
    line1Bold: "Built",
    line1Italic: "for",
    line2Italic: "New",
    line2Bold: "YORK.",
  },
  description: siteConfig.description,
  primaryCta: {
    label: "View Portfolio",
    href: "#figures",
  } satisfies NavItem,
  secondaryCta: {
    label: "Brokers",
    href: "/broker-portal",
  } satisfies NavItem,
  scrollTarget: "#story",
} as const;
