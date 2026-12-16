export type Category = keyof typeof CATS;
export type Amenity = [number, string, Category];
export type Floor = { code: string; name: string; items: Amenity[] };
export const CATS = {
  WELLNESS: "Wellness",
  "PLAY + MOVEMENT": "Play + movement",
  "GATHER + SOCIAL": "Gather + social",
  FAMILY: "Family",
  WORK: "Work",
  EVERYDAY: "Everyday",
};
export const FLOORS: Floor[] = [
  {
    code: "R",
    name: "Roof",
    items: [
      [20, "Jacuzzi", "WELLNESS"],
      [21, "Pool", "WELLNESS"],
      [22, "Kid's playground", "FAMILY"],
      [23, "Pet playground", "PLAY + MOVEMENT"],
      [24, "Grill station", "GATHER + SOCIAL"],
      [25, "Seating area", "GATHER + SOCIAL"],
    ],
  },
  {
    code: "03",
    name: "3rd floor",
    items: [
      [17, "Bar lounge", "GATHER + SOCIAL"],
      [18, "Outdoor seating", "GATHER + SOCIAL"],
      [19, "Outdoor pickleball court", "PLAY + MOVEMENT"],
    ],
  },
  {
    code: "02",
    name: "2nd floor",
    items: [
      [12, "Party room", "GATHER + SOCIAL"],
      [13, "Kid's play area", "FAMILY"],
      [14, "Co-working spaces", "WORK"],
      [15, "Conference room", "WORK"],
      [16, "Public bathroom", "EVERYDAY"],
    ],
  },
  {
    code: "01",
    name: "1st floor",
    items: [
      [10, "Double-height lounge", "GATHER + SOCIAL"],
      [11, "Package room", "EVERYDAY"],
    ],
  },
  {
    code: "C",
    name: "Cellar",
    items: [
      [5, "Fitness center", "PLAY + MOVEMENT"],
      [6, "Media room", "GATHER + SOCIAL"],
      [7, "Spa", "WELLNESS"],
      [8, "Game room", "PLAY + MOVEMENT"],
      [9, "Public bathroom", "EVERYDAY"],
    ],
  },
  {
    code: "SC",
    name: "Sub-cellar",
    items: [
      [1, "Pet spa", "WELLNESS"],
      [2, "Rock climbing", "PLAY + MOVEMENT"],
      [3, "Laundry", "EVERYDAY"],
      [4, "Bike room", "EVERYDAY"],
    ],
  },
];

export const colors: Record<Category, string> = {
  WELLNESS: "#598572",
  "PLAY + MOVEMENT": "#507fa3",
  "GATHER + SOCIAL": "#b76c4b",
  FAMILY: "#af8139",
  WORK: "#5a757b",
  EVERYDAY: "#82796c",
};
export const pad = (n: number) => String(n).padStart(2, "0");
