import { buildings } from "@/lib/data/buildings";

type Location = {
  id: string;
  x: number;
  y: number;
  name: string;
  neighborhood: string;
  borough: "Manhattan" | "Brooklyn";
  address: string;
  image: string;
  units?: number;
  stories?: number;
  status?: string;
  opening?: string;
  category?: string;
};

const photo = (name: string) => `/images/buildings/${name}.webp`;

/* ── Real coordinates → map coordinates ──────────────────────────
   The map artwork (map-land.ts, 600 × 1060) is a north-up Web Mercator
   trace of the real coastline. This affine fit was solved by least squares
   on coastline landmarks (Roosevelt Island tips, Governors Island, Mill Rock,
   Rikers Island, Marble Hill, the southern tip of Manhattan); it matches
   them to within ~2–6 map units (≈ 50–150 m). Pass real lat/lon, never x/y. */
const mercator = (lat: number) =>
  (Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180) / Math.PI;

function toMap(lat: number, lon: number) {
  const m = mercator(lat);
  return {
    x: Math.round((3552.7562508 * lon - 93.5755254 * m + 267194.6768012) * 10) / 10,
    y: Math.round((-41.0408514 * lon - 3329.4841352 * m + 146371.0057882) * 10) / 10,
  };
}

function featured(id: string, lat: number, lon: number, image?: string): Location {
  const building = buildings.find((entry) => entry.id === id);
  if (!building) throw new Error(`Missing featured location: ${id}`);

  return {
    id,
    ...toMap(lat, lon),
    name: building.name,
    neighborhood: building.hood === "Downtown Brooklyn"
      ? building.hood
      : `${building.hood}, ${building.boro}`,
    borough: building.boro,
    address: building.address,
    image: image ? photo(image) : building.image ?? photo(id),
    units: building.units,
    stories: building.stories,
    status: building.status,
  };
}

function brooklyn(
  id: string,
  name: string,
  neighborhood: string,
  lat: number,
  lon: number,
  { image, ...details }: Pick<Location, "status" | "opening" | "category"> & { image?: string },
): Location {
  return {
    id,
    ...toMap(lat, lon),
    name,
    neighborhood: `${neighborhood}, Brooklyn`,
    borough: "Brooklyn",
    address: `${name}, Brooklyn, NY`,
    image: photo(image ?? id),
    ...details,
  };
}

// Order = the map tour (north to south). Coordinates are the real building locations.
export const locations = [
  featured("inwood", 40.8628226, -73.9178816, "inwood-location"),
  featured("sunrose", 40.83167, -73.94822, "sunrose-location"),
  featured("60-west-125th", 40.80709, -73.94455, "60-west-125th-location"),
  brooklyn("97-west-street", "97 West Street", "Greenpoint", 40.7315637, -73.9596547, {
    status: "In development",
    opening: "2028",
  }),
  featured("dome", 40.7303118, -73.951647, "dome-location"),
  brooklyn("679-grand-street", "679 Grand Street", "Williamsburg", 40.7117039, -73.9453217, { category: "Residential" }),
  brooklyn("70-bushwick-avenue", "70 Bushwick Avenue", "Williamsburg", 40.71277, -73.94148, { category: "Residential", image: "70-bushwick-avenue-location" }),
  brooklyn("17-troutman-street", "17 Troutman Street", "Bushwick", 40.697668, -73.9337736, { category: "Residential" }),
  brooklyn("735-737-bushwick-avenue", "735-737 Bushwick Avenue", "Bushwick", 40.6962526, -73.9298022, { category: "Residential" }),
  brooklyn("894-bushwick-avenue", "894 Bushwick Avenue", "Bushwick", 40.6933, -73.92552, { category: "Residential" }),
  brooklyn("934-lafayette-avenue", "934 Lafayette Avenue", "Bushwick", 40.691534, -73.934951, { category: "Residential" }),
  brooklyn("801-bedford-avenue", "801 Bedford Avenue", "Bedford-Stuyvesant", 40.69655, -73.95621, { category: "Residential" }),
  featured("99-fleet", 40.6927, -73.982, "99-fleet-street"),
  featured("the-fleet", 40.69225, -73.98201, "the-fleet-location"),
  brooklyn("276-278-nostrand-avenue", "276-278 Nostrand Avenue", "Bedford-Stuyvesant", 40.69034, -73.95199, { category: "Mixed-Use" }),
  featured("1889-atlantic", 40.6771777, -73.9220895, "1889-atlantic-location"),
  brooklyn("1634-church-avenue", "1634 Church Avenue", "Flatbush", 40.6489613, -73.9641039, { category: "Mixed-Use" }),
];
