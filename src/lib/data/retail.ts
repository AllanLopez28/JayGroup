// Commercial inventory provided by The Jay Group (Dec 2026). Lease rents intentionally not published.
import { getBuildingById } from "@/lib/data/buildings";
import { formatSf } from "@/components/sections/retail/formatSf";
import type { CommercialBuilding, CommercialPhoto, CommercialSpace, SpaceStatus } from "@/lib/types";
import coldStoneStorefront from "../../../public/images/commercial/cold-stone-storefront.jpg";

const coldStone = [
  { src: coldStoneStorefront.src, caption: "Storefront", alt: "Illuminated Cold Stone Creamery storefront at The Dome Greenpoint at night" },
  { src: "/images/commercial/cold-stone-counter-1448.webp", caption: "Interior", alt: "Ice cream display cases and menu boards inside Cold Stone Creamery" },
];
const crunch = [
  { src: "/images/commercial/crunch-hiit-zone-1086.webp", caption: "HIIT Zone", alt: "HIIT Zone with punching bags and training racks at Crunch Fitness in Inwood" },
  { src: "/images/commercial/crunch-training-floor.jpg", caption: "Training floor", alt: "Free weights and training benches at Crunch Fitness in Inwood" },
  { src: "/images/commercial/crunch-recovery-area.jpg", caption: "Recovery area", alt: "Recovery stations with wood dividers at Crunch Fitness in Inwood" },
];
const dyckmanBeer = [
  { src: "/images/commercial/dyckman-beer-storefront-1448.webp", caption: "Storefront", alt: "Dyckman Beer Company logo on the roll-down gate of its storefront at Inwood Living" },
];
const arwaCoffee = [
  { src: "/images/commercial/arwa.jpg", caption: "Storefront", alt: "Arwa Yemeni Coffee storefront at The Fleet Brooklyn, with a camel out front" },
];
const goldenEra = [
  { src: "/images/commercial/golden-era-coming-soon-1437.webp", caption: "Coming soon", alt: "Golden Era Social Adult Day Care logo with a coming soon sign", contain: { background: "#ffffff" } },
];
const roundTheClock = [
  { src: "/images/commercial/round-the-clock-nursery-coming-soon-1254.webp", caption: "Coming soon", alt: "Round The Clock Nursery logo with a coming soon sign", contain: { background: "#ffffff" } },
];
const brooklynMontessori = [
  { src: "/images/commercial/brooklyn-montessori-coming-soon-1439.webp", caption: "Coming soon", alt: "Brooklyn Heights Montessori School logo with a coming soon sign", contain: { background: "#ffffff" } },
];
const ponceBank = [
  { src: "/images/commercial/ponce-bank-exterior.jpeg", caption: "Exterior", alt: "Street-level entrance of Ponce Bank at Inwood Living" },
  { src: "/images/commercial/ponce-bank-lobby-1536.webp", caption: "Interior", alt: "Lobby and service area inside the Ponce Bank branch in Inwood" },
  { src: "/images/commercial/ponce-bank-counter.jpeg", caption: "Service counter", alt: "Employee at the service counter inside Ponce Bank in Inwood" },
];
const domeSpaceA = [
  { src: "/images/commercial/the-dome-space-a-1269.webp", caption: "Storefront", alt: "Arched ground-floor storefront at The Dome Greenpoint" },
];
const domeSpaceB = [
  { src: "/images/commercial/the-dome-corner-1826.webp", caption: "Corner of McGuinness Blvd", alt: "The Dome Greenpoint seen from McGuinness Boulevard, with arched storefronts on the ground floor" },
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

export const retail: CommercialBuilding[] = [
  {
    ...featured("inwood", {
      // General photo of the tower: spaces without a photo of their own show it on their card.
      facade: "/images/commercial/banner.jpeg",
      additionalPhotos: [
        { ...crunch[1], caption: "Crunch Fitness" },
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
      { slug: "ponce-bank", titleLead: "Ponce", titleAccent: "Bank", name: "Ponce Bank", status: "leased", use: "Bank branch", sf: null, cardSizeReference: "dyckman-beer-company", where: "Commercial podium", description: "Ponce Bank is a bank founded in 1960 in the Bronx, New York, and owned by Ponce Financial Group, Inc. It operates primarily across the New York and New Jersey metropolitan area.", photos: ponceBank, cardPhoto: ponceBank[1], cardPhotoPosition: "35% 50%" },
      { slug: "crunch-fitness", titleLead: "Crunch", titleAccent: "Fitness", name: "Crunch Fitness", status: "leased", use: "Gym", sf: 20000, where: "Lower level", terms: "20-year lease", description: "Crunch Fitness is an international gym chain founded in 1989 in Greenwich Village, New York, known for blending traditional training with a playful approach and its No Judgments philosophy.", photos: crunch, cardPhotoPosition: "50% 25%" },
      { slug: "dyckman-beer-company", titleLead: "Dyckman", titleAccent: "Beer Company", cardPhotoPosition: "15% 50%", name: "Dyckman Beer Company", status: "leased", use: "Brewery and events", sf: 6103, where: "Ground floor", description: "Dyckman Beer Co. is a New York City craft beer brand founded in 2012, widely cited as the first Latino owned brewery in NYC, known for beers inspired by Uptown Manhattan with subtle Dominican influences.", photos: dyckmanBeer },
      { slug: "golden-era-adult-daycare", titleLead: "Golden Era", titleAccent: "Adult Daycare", name: "Golden Era Adult Daycare", status: "leased", use: "Adult day care", sf: null, cardSizeReference: "dyckman-beer-company", where: "Commercial podium", description: "Golden Era Adult Day Care refers to daytime senior care providers, most notably Golden Era Medical Adult Day Care in Edison, New Jersey and Golden Era Social Adult Day Care in New York, that offer structured supervision, socialization, and family respite.", photos: goldenEra },
      { slug: "corner-storefront", titleLead: "Corner", titleAccent: "Storefront", cardPhotoPosition: "50% 85%", name: "Corner storefront", status: "available", use: "Retail", sf: 2500, where: "Ground floor corner", terms: "Immediate delivery · up to about 5,000 SF on the ground floor" },
    ],
  },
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
      { slug: "cold-stone-creamery", titleLead: "Cold Stone", titleAccent: "Creamery", name: "Cold Stone Creamery", status: "leased", use: "Ice cream shop", sf: 1850, where: "Ground floor", terms: "10-year lease", description: "Cold Stone Creamery is an international ice cream parlor chain best known for mixing fresh, in house ice cream with custom toppings on a frozen granite slab right in front of you. Founded in 1988.", photos: coldStone, cardPhoto: coldStone[1], cardPhotoPosition: "20% 50%" },
      { slug: "space-a", titleLead: "Space A", titleAccent: "Ground floor", cardPhotoPosition: "50% 85%", photos: domeSpaceA, name: "Ground Floor · Space A", status: "available", use: "Retail", sf: 1450, where: "Ground floor", terms: "Immediate delivery" },
      { slug: "space-b", titleLead: "Space B", titleAccent: "Ground floor", cardPhotoPosition: "50% 82%", photos: domeSpaceB, name: "Ground Floor · Space B", status: "available", use: "Retail", sf: 2800, where: "Ground floor, corner of McGuinness Blvd", terms: "Immediate delivery · combines with Space A for 4,250 SF" },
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
      { slug: "arwa-coffee", titleLead: "Arwa", titleAccent: "Coffee", cardPhotoPosition: "15% 40%", name: "Arwa Coffee", status: "leased", use: "Café", sf: 1600, where: "Ground floor, 275 Flatbush Ave Ext", description: "Arwa Coffee, also known as Arwa Yemeni Coffee, is a specialty Yemeni coffee shop chain known for freshly roasted beans from Yemen, including the Haraz region and Sana'a Province, spiced traditional brews, signature lattes, and desserts. Founded in Richardson, Texas in 2023 as Texas's first Yemeni coffee shop, it has expanded to multiple U.S. locations.", photos: arwaCoffee },
      { slug: "remaining-ground-floor-retail", titleLead: "Ground-floor", titleAccent: "Retail", cardPhotoPosition: "50% 90%", name: "Remaining ground-floor retail", status: "available", use: "Retail", sf: 2100, sfApprox: true, where: "102–104 Fleet Pl / 287 Flatbush Ave Ext", terms: "In lease-up" },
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
      { slug: "the-brooklyn-montessori-school", titleLead: "Brooklyn", titleAccent: "Montessori School", name: "The Brooklyn Montessori School", status: "leased", use: "School", sf: 4000, where: "Ground floor", description: "Brooklyn Heights Montessori School (BHMS) is a private, nonprofit Montessori school in Cobble Hill, Brooklyn, serving children from age 2 through 8th grade (roughly ages 2 to 14). Founded in 1965, it combines traditional three year Montessori learning cycles with an integrated curriculum and dual accreditation.", photos: brooklynMontessori },
      { slug: "ground-floor-remnant", titleLead: "Ground-floor", titleAccent: "Remnant", cardPhotoPosition: "50% 90%", name: "Ground-floor remnant", status: "inquire", use: "Retail", sf: 600, sfApprox: true, where: "Ground floor", terms: "No active listing" },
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
      { slug: "round-the-clock-nursery", titleLead: "Round The Clock", titleAccent: "Nursery", name: "Round The Clock Nursery", status: "leased", use: "Early childhood center", sf: 15512, where: "Ground floor and lower level", terms: "15-year lease", description: "Round The Clock Nursery is a nonprofit early childhood education and childcare organization in Harlem and the Bronx, New York, founded in 1996. It focuses on flexible, educationally driven care, including support for nontraditional work schedules, with a philosophy centered on diversity, individual student needs, and independent child led learning.", photos: roundTheClock },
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
      { slug: "ground-floor-retail", titleLead: "Ground-floor", titleAccent: "Retail", cardPhotoPosition: "50% 90%", name: "Ground-floor retail", status: "inquire", use: "Retail", sf: 4829, where: "Ground floor", terms: "No tenant reported · contact The Jay Group directly" },
    ],
  },
];


export const spaceStatusLabel: Record<SpaceStatus, string> = {
  available: "Available", leased: "Leased", inquire: "Inquire", development: "In development",
};

/* ---------- Banner (home, #retail) ---------- */

export const retailBanner = {
  // TODO(client): confirmar que la foto es Inwood Living (3880 Ninth Ave).
  image: {
    src: "/images/commercial/banner.jpeg",
    alt: "Inwood Living, a mixed-use tower with ground-floor commercial space, in Inwood, Manhattan",
    position: "55% 72%",
  },
  // TODO(client): confirmar el texto del banner. Solo nombra inquilinos que ya están en `retail`.
  body: [
    "Ground-floor storefronts and commercial space in buildings we develop, lease and manage ourselves, home to neighborhood names like Cold Stone Creamery, Crunch Fitness and Ponce Bank.",
  ],
  ctaLabel: "View commercial spaces",
};

/** Banner figures, always computed from the inventory. */
export function getRetailTotals() {
  const spaces = retail.flatMap((building) => building.spaces);
  return {
    homes: retail.reduce((total, building) => total + (building.homes ?? 0), 0),
    spaces: spaces.length,
    buildings: retail.length,
    available: spaces.filter(({ status }) => status === "available").length,
  };
}

/* ---------- Lookups and links ---------- */

export function getCommercialBuilding(slug: string) {
  return retail.find((building) => building.slug === slug);
}

export function getCommercialSpace(buildingSlug: string, spaceSlug: string) {
  const building = getCommercialBuilding(buildingSlug);
  const space = building?.spaces.find((item) => item.slug === spaceSlug);
  return building && space ? { building, space } : undefined;
}

/** Link to a building block on the list page. */
export function commercialHref(slug: string) {
  return `/commercial#${slug}`;
}

export function commercialSpaceHref(building: CommercialBuilding, space: CommercialSpace) {
  return `/commercial/${building.slug}/${space.slug}`;
}

/** Previous / next walk every space in `retail` order, wrapping around. Position is within the building. */
export function getCommercialNavigation(building: CommercialBuilding, space: CommercialSpace) {
  const all = retail.flatMap((item) => item.spaces.map((entry) => commercialSpaceHref(item, entry)));
  const index = all.indexOf(commercialSpaceHref(building, space));
  return {
    position: building.spaces.indexOf(space) + 1,
    total: building.spaces.length,
    previous: all[(index + all.length - 1) % all.length],
    next: all[(index + 1) % all.length],
  };
}

/* ---------- Photos ---------- */

/** The building photo with a caption (gallery cover when it is the hero). */
export function buildingPhoto(building: CommercialBuilding): CommercialPhoto {
  return building.gallery.find(({ src }) => src === building.heroImage.src) ?? { ...building.heroImage, caption: "Exterior" };
}

/** Card photos: the business's own exterior when there is one (cardPhoto or its first photo), otherwise the building photo. */
export function spaceCardPhoto(building: CommercialBuilding, space: CommercialSpace): CommercialPhoto {
  return space.cardPhoto ?? space.photos?.[0] ?? buildingPhoto(building);
}

export function spaceMosaicPhotos(building: CommercialBuilding, space: CommercialSpace): CommercialPhoto[] {
  // TODO(client): photo for spaces without their own pictures (the building photo stands in).
  return space.photos?.length ? space.photos.slice(0, 3) : [buildingPhoto(building)];
}

/* ---------- Copy and figures, derived from the fields above ---------- */

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
const upperFirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "on the ground floor of The Dome Greenpoint, corner of McGuinness Blvd" */
function placeIn(space: CommercialSpace, building: CommercialBuilding) {
  const [main, ...rest] = space.where.split(", ");
  const detail = rest.length ? `, ${rest.join(", ")}` : "";
  if (/^\d/.test(space.where)) return `at ${building.name} (${space.where})`;
  if (/^(ground|lower|upper|second|first)\b/i.test(main)) return `on the ${lowerFirst(main)} of ${building.name}${detail}`;
  if (/\bof\b/.test(main)) return `at ${building.name}, ${lowerFirst(space.where)}`;
  return `in the ${lowerFirst(main)} of ${building.name}${detail}`;
}

/** "Immediate delivery · combines with Space A" → "Immediate delivery; combines with Space A." */
function termsSentence(terms?: string) {
  return terms ? ` ${upperFirst(terms.split(" · ").join("; "))}.` : "";
}

/** Approved description, or a factual one built only from existing fields. Missing fields are left out. */
export function describeSpace(space: CommercialSpace, building: CommercialBuilding) {
  if (space.description) return space.description;
  const area = space.sf === null ? null : `${space.sfApprox ? "about " : ""}${formatSf({ value: space.sf })} SF`;
  const place = placeIn(space, building);
  const lease = space.terms?.match(/^(\d+)-year lease$/i);

  if (space.status === "leased") {
    const occupies = area ? `occupies ${area} ${place}` : `operates ${place}`;
    return `${space.name} ${occupies}${lease ? `, under a ${lease[1]}-year lease.` : `.${termsSentence(space.terms)}`}`;
  }

  const what = `${lowerFirst(space.use)} space ${place}`;
  const lead = area ? `${upperFirst(area)} of ${what}.` : `${upperFirst(what)}.`;
  const note = space.sf === null && space.sfNote ? ` ${upperFirst(space.sfNote)}.` : "";
  return `${lead}${note}${termsSentence(space.terms)}`;
}

export type SpaceFact = { label: string; value: string; unit?: string };

/** Size, then lease / terms / floor, then use. */
export function spaceFacts(space: CommercialSpace): SpaceFact[] {
  const size: SpaceFact = space.sf === null
    ? { label: "Size", value: space.sfNote ?? "Not disclosed" }
    : { label: "Size", value: formatSf({ value: space.sf, approx: space.sfApprox }), unit: "SF" };
  const lease = space.terms?.match(/(\d+)-year lease/i);
  const second: SpaceFact = lease
    ? { label: "Lease", value: `${lease[1]} years` }
    : space.terms
      ? { label: "Terms", value: space.terms }
      : { label: /floor|level/i.test(space.where) ? "Floor" : "Location", value: space.where };
  return [size, second, { label: "Use", value: space.use }];
}
