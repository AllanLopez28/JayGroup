// Commercial inventory provided by The Jay Group (Dec 2026). Lease rents intentionally not published.
import { getBuildingById } from "@/lib/data/buildings";
import type { CommercialBuilding, CommercialPhoto, SpaceStatus } from "@/lib/types";
import coldStoneStorefront from "../../../public/images/commercial/cold-stone-storefront.jpg";
import coldStoneInterior from "../../../public/images/commercial/cold-stone-interior.jpg";

const coldStone = [
  { src: coldStoneStorefront.src, caption: "Storefront", alt: "Illuminated Cold Stone Creamery storefront at The Dome Greenpoint at night" },
  { src: coldStoneInterior.src, caption: "Interior", alt: "Ice cream display cases and menu boards inside Cold Stone Creamery" },
];
const crunch = [
  { src: "/images/commercial/crunch-training-floor.jpg", caption: "Training floor", alt: "Free weights and training benches at Crunch Fitness in Inwood" },
  { src: "/images/commercial/crunch-recovery-area.jpg", caption: "Recovery area", alt: "Recovery stations with wood dividers at Crunch Fitness in Inwood" },
];
const ponceBank = [
  { src: "/images/commercial/ponce-bank-exterior.jpeg", caption: "Exterior", alt: "Street-level entrance of Ponce Bank at Inwood Living" },
  { src: "/images/commercial/ponce-bank-interior.jpeg", caption: "Interior", alt: "Lobby and service area inside the Ponce Bank branch in Inwood" },
  { src: "/images/commercial/ponce-bank-counter.jpeg", caption: "Service counter", alt: "Employee at the service counter inside Ponce Bank in Inwood" },
];

function featured(id: string, { facade, additionalPhotos = [] }: {
  facade?: string;
  additionalPhotos?: CommercialPhoto[];
} = {}) {
  const building = getBuildingById(id);
  if (!building) throw new Error(`Commercial inventory references an unknown building: ${id}`);
  const galleryCover = {
    src: facade ?? building.image ?? `/images/buildings/${id}.webp`,
    alt: `Exterior of ${building.name}`,
    caption: "Exterior",
  };
  return {
    name: building.name,
    neighborhood: building.hood === "Downtown Brooklyn" ? building.hood : `${building.hood}, ${building.boro}`,
    homes: building.units,
    stories: building.stories,
    website: building.url,
    heroImage: { src: galleryCover.src, alt: galleryCover.alt },
    gallery: [galleryCover, ...additionalPhotos],
  };
}

const westCover = {
  src: "/images/buildings/97-west-street.webp",
  alt: "Waterfront rendering of 97 West Street in Greenpoint",
  caption: "Rendering",
};

export const retail: CommercialBuilding[] = [
  {
    ...featured("dome", {
      facade: "/images/commercial/the-dome-vertical.jpg",
      additionalPhotos: [
        { ...coldStone[0], caption: "Cold Stone Creamery" },
        { ...coldStone[1], caption: "Cold Stone · interior" },
      ],
    }),
    slug: "the-dome", titleLead: "The Dome", titleAccent: "Greenpoint",
    address: "210 Greenpoint Ave / 237 McGuinness Blvd, Brooklyn",
    category: "Retail", state: "available",
    totalSf: { value: 6100 }, availableSf: { value: 4250 }, leasedSf: { value: 1850 },
    summary: "2 spaces available · 4,250 SF", summaryNote: "Cold Stone Creamery · 1,850 SF",
    description: "Ground-floor retail beneath 70 homes at McGuinness Boulevard and Greenpoint Avenue. Two spaces are ready now and can be combined into 4,250 SF.",
    transit: "Two blocks from the G train.",
    spaces: [
      { name: "Ground Floor · Space A", status: "available", use: "Retail", sf: 1450, where: "Ground floor", terms: "Immediate delivery" },
      { name: "Ground Floor · Space B", status: "available", use: "Retail", sf: 2800, where: "Ground floor, corner of McGuinness Blvd", terms: "Immediate delivery · combines with Space A for 4,250 SF" },
      { name: "Cold Stone Creamery", status: "leased", use: "Ice cream shop", sf: 1850, where: "Ground floor", terms: "10-year lease", photos: coldStone },
    ],
  },
  {
    ...featured("1889-atlantic"),
    slug: "1889-atlantic", titleLead: "1889", titleAccent: "Atlantic Avenue",
    address: "1889 Atlantic Ave (1885–1887 Atlantic Ave), Brooklyn",
    category: "Retail", state: "inquire",
    totalSf: { value: 4829 }, availableSf: { value: null, note: "Contact us" }, leasedSf: { value: null, note: "No tenant reported" },
    summary: "Contact for availability", summaryNote: "4,829 SF on the ground floor",
    description: "A 4,829 SF ground-floor space beneath 80 homes on Atlantic Avenue. No tenant is reported; ask our team about availability.",
    transit: "Three-minute walk to the A and C trains at Ralph Avenue.",
    spaces: [
      { name: "Ground-floor retail", status: "inquire", use: "Retail", sf: 4829, where: "Ground floor", terms: "No tenant reported · contact The Jay Group directly" },
    ],
  },
  {
    ...featured("the-fleet"),
    slug: "the-fleet", titleLead: "The Fleet", titleAccent: "Brooklyn",
    address: "102–110 Fleet Pl / 275–287 Flatbush Ave Ext, Brooklyn",
    category: "Retail", state: "available",
    totalSf: { value: 3700 }, availableSf: { value: 2100, approx: true }, leasedSf: { value: 1600 },
    summary: "About 2,100 SF available", summaryNote: "Arwa Coffee · 1,600 SF",
    description: "Ground-floor retail at the base of a 30-story tower with 495 homes, a block from LIU and Trader Joe's.",
    transit: "Less than 500 feet from the DeKalb Avenue subway station.",
    spaces: [
      { name: "Arwa Coffee", status: "leased", use: "Café", sf: 1600, where: "Ground floor, 275 Flatbush Ave Ext" },
      { name: "Remaining ground-floor retail", status: "available", use: "Retail", sf: 2100, sfApprox: true, where: "102–104 Fleet Pl / 287 Flatbush Ave Ext", terms: "In lease-up" },
    ],
  },
  {
    ...featured("99-fleet", { facade: "/images/buildings/99-fleet-location.webp" }),
    slug: "99-fleet", titleLead: "99", titleAccent: "Fleet Place",
    address: "99 / 101 Fleet Place, Downtown Brooklyn",
    category: "Retail", state: "leased",
    totalSf: { value: 4600 }, availableSf: { value: null, note: "Not listed" }, leasedSf: { value: 4000 },
    summary: "Leased to The Brooklyn Montessori School", summaryNote: "About 600 SF remnant, not listed",
    description: "Ground-floor space beneath a 21-story tower with 294 homes, home to The Brooklyn Montessori School.",
    spaces: [
      { name: "The Brooklyn Montessori School", status: "leased", use: "School", sf: 4000, where: "Ground floor" },
      { name: "Ground-floor remnant", status: "inquire", use: "Retail", sf: 600, sfApprox: true, where: "Ground floor", terms: "No active listing" },
    ],
  },
  {
    ...featured("inwood", {
      facade: "/images/commercial/Crunch.jpeg",
      additionalPhotos: [
        { ...crunch[0], caption: "Crunch Fitness" },
        { ...ponceBank[1], caption: "Ponce Bank" },
      ],
    }),
    slug: "inwood", titleLead: "Inwood", titleAccent: "Living",
    address: "401 W 207th St / 3880 Ninth Ave, Manhattan",
    category: "Commercial", state: "available",
    totalSf: { value: 32500, plus: true }, availableSf: { value: 2500 }, leasedSf: { value: 30000, plus: true },
    summary: "Corner storefront available · 2,500 SF", summaryNote: "Crunch Fitness, Ponce Bank and 2 more",
    description: "A commercial podium beneath 270 homes, facing the University Heights Bridge. Crunch Fitness, Dyckman Beer Company, Ponce Bank and Golden Era Adult Daycare are open here, and a corner storefront is ready now.",
    transit: "Close to the A and 1 trains.",
    spaces: [
      { name: "Crunch Fitness", status: "leased", use: "Gym", sf: 20000, where: "Lower level", terms: "20-year lease", photos: crunch },
      { name: "Ponce Bank", status: "leased", use: "Bank branch", sf: null, where: "Commercial podium", photos: ponceBank },
      { name: "Corner storefront", status: "available", use: "Retail", sf: 2500, where: "Ground floor corner", terms: "Immediate delivery · up to about 5,000 SF on the ground floor" },
      { name: "Dyckman Beer Company", status: "leased", use: "Brewery and events", sf: 6103, where: "Ground floor" },
      { name: "Golden Era Adult Daycare", status: "leased", use: "Adult day care", sf: null, where: "Commercial podium" },
    ],
  },
  {
    ...featured("sunrose", { facade: "/images/buildings/sunrose-location.webp" }),
    slug: "sunrose", titleLead: "Sunrose", titleAccent: "Tower",
    address: "620 W 153rd St (621 W 152nd St), Manhattan",
    category: "Community facility", state: "leased",
    totalSf: { value: 15512 }, availableSf: { value: null, note: "Fully leased" }, leasedSf: { value: 15512 },
    summary: "Fully leased", summaryNote: "Round The Clock Nursery · 15-year lease",
    description: "Community facility space on the ground floor and lower level of a 28-story tower with 238 homes, fully leased to Round The Clock Nursery.",
    transit: "Close to the 1, A, B, C and D trains.",
    spaces: [
      { name: "Round The Clock Nursery", status: "leased", use: "Early childhood center", sf: 15512, where: "Ground floor and lower level", terms: "15-year lease" },
    ],
  },
  {
    slug: "97-west", name: "97 West Street", titleLead: "97", titleAccent: "West Street",
    neighborhood: "Greenpoint, Brooklyn", address: "97 West St (79–91 West St / 14 Greenpoint Ave), Brooklyn",
    category: "Retail", state: "development",
    totalSf: { value: null, note: "In planning" }, availableSf: { value: null, note: "Target 2028" },
    leasedSf: { value: null, note: "—" }, developmentNote: "Opening 2028",
    summary: "In development · target 2028", summaryNote: "Riverfront retail podium",
    description: "A retail podium on the East River waterfront, at the base of our next development in Greenpoint. Plans are in progress.",
    heroImage: westCover, gallery: [westCover],
    spaces: [
      { name: "Riverfront retail podium", status: "development", use: "Retail", sf: null, sfNote: "Size being defined", where: "Base of the development, facing the East River", terms: "Target 2028" },
    ],
  },
];

export const spaceStatusLabel: Record<SpaceStatus, string> = {
  available: "Available", leased: "Leased", inquire: "Inquire", development: "In development",
};

export function getCommercialBuilding(slug: string) {
  return retail.find((building) => building.slug === slug);
}

export function commercialHref(slug: string) {
  return `/commercial/${slug}`;
}

export function getCommercialNavigation(slug: string) {
  const index = retail.findIndex((building) => building.slug === slug);
  return {
    position: index + 1,
    total: retail.length,
    previous: commercialHref(retail[(index + retail.length - 1) % retail.length].slug),
    next: commercialHref(retail[(index + 1) % retail.length].slug),
  };
}
