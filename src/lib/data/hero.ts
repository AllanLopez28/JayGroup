import { siteConfig } from "@/lib/data/site";
import type { HeroClip, NavItem } from "@/lib/types";

export const heroClips: HeroClip[] = [
  {
    id: "the-fleet-01",
    src: "/videos/TheFleetBrooklyn0.mp4",
    buildingId: "the-fleet",
  },
  {
    id: "99-fleet-01",
    src: "/videos/99FleetPl-trimed.mp4",
    buildingId: "99-fleet",
  },
  {
    id: "sunrose-01",
    src: "/videos/SunroseTower.mp4",
    buildingId: "sunrose",
  },
  {
    id: "dome-01",
    src: "/videos/TheDome.mp4",
    buildingId: "dome",
  },
  {
    id: "inwood-01",
    src: "/videos/Inwood%20Living.mp4",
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
