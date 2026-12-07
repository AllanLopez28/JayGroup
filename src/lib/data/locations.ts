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

function featured(id: string, x: number, y: number, image?: string): Location {
  const building = buildings.find((entry) => entry.id === id);
  if (!building) throw new Error(`Missing featured location: ${id}`);

  return {
    id,
    x,
    y,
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
  x: number,
  y: number,
  details: Pick<Location, "status" | "opening" | "category">,
): Location {
  return {
    id,
    x,
    y,
    name,
    neighborhood: `${neighborhood}, Brooklyn`,
    borough: "Brooklyn",
    address: `${name}, Brooklyn, NY`,
    image: photo(id),
    ...details,
  };
}

export const locations = [
  featured("inwood", 390, 76.6, "inwood-location"),
  featured("sunrose", 289, 235.5, "sunrose-location"),
  brooklyn("97-west-street", "97 West Street", "Greenpoint", 270, 689, {
    status: "In development",
    opening: "2028",
  }),
  featured("dome", 293.7, 677),
  brooklyn("679-grand-street", "679 Grand Street", "Williamsburg", 327, 762, { category: "Residential" }),
  brooklyn("70-bushwick-avenue", "70 Bushwick Avenue", "Williamsburg", 346, 771.5, { category: "Residential" }),
  brooklyn("17-troutman-street", "17 Troutman Street", "Bushwick", 360.3, 811.6, { category: "Residential" }),
  brooklyn("735-737-bushwick-avenue", "735-737 Bushwick Avenue", "Bushwick", 378.3, 831.1, { category: "Residential" }),
  brooklyn("894-bushwick-avenue", "894 Bushwick Avenue", "Bushwick", 410.2, 845.5, { category: "Residential" }),
  brooklyn("934-lafayette-avenue", "934 Lafayette Avenue", "Bushwick", 392.3, 866, { category: "Residential" }),
  brooklyn("801-bedford-avenue", "801 Bedford Avenue", "Bedford-Stuyvesant", 281.7, 826.1, { category: "Residential" }),
  featured("99-fleet", 167, 836, "99-fleet-location"),
  featured("the-fleet", 189, 848),
  brooklyn("276-278-nostrand-avenue", "276-278 Nostrand Avenue", "Bedford-Stuyvesant", 304.9, 860.9, { category: "Mixed-Use" }),
  featured("1889-atlantic", 435.1, 919.3),
  brooklyn("1634-church-avenue", "1634 Church Avenue", "Flatbush", 276.1, 1029.8, { category: "Mixed-Use" }),
];
