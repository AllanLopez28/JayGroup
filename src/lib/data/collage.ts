export type CollagePhoto = {
  src: string;
  /** intrinsic size of the file: the tile crops it, so the browser must pick by height too */
  width: number;
  height: number;
  alt: string;
  /** object-position inside the tile (the tiles crop most photos) */
  position?: string;
};

/** One column of the strip: a tall photo, a wide feature photo, or two stacked photos. */
export type CollageColumn =
  | { kind: "tall" | "feature"; photo: CollagePhoto }
  | { kind: "stack"; short: "top" | "bottom"; photos: [CollagePhoto, CollagePhoto] };

const dir = "/images/collage";

export const collageColumns: CollageColumn[] = [
  {
    kind: "tall",
    photo: { src: `${dir}/inwood-living-dining-2400.webp`, width: 2400, height: 1600, alt: "Living and dining room with city views at Inwood", position: "48% 50%" },
  },
  {
    kind: "stack",
    short: "top",
    photos: [
      { src: `${dir}/playroom-1199.webp`, width: 1199, height: 800, alt: "Space-themed children's playroom", position: "40% 55%" },
      { src: `${dir}/game-room-800.webp`, width: 800, height: 800, alt: "Residents' game room with arcade machines and foosball" },
    ],
  },
  {
    kind: "feature",
    photo: { src: `${dir}/99-fleet-rooftop-1536.webp`, width: 1536, height: 1024, alt: "Landscaped rooftop terrace with built-in loungers at 99 Fleet", position: "62% 50%" },
  },
  {
    kind: "stack",
    short: "bottom",
    photos: [
      { src: `${dir}/rooftop-bbq-1199.webp`, width: 1199, height: 800, alt: "Rooftop grilling stations under a pergola", position: "55% 50%" },
      { src: `${dir}/lobby-lounge-678.webp`, width: 678, height: 452, alt: "Lobby lounge with curved banquette seating" },
    ],
  },
  {
    kind: "tall",
    photo: { src: `${dir}/inwood-kitchen-2400.webp`, width: 2400, height: 1600, alt: "Kitchen with island seating open to the living room", position: "52% 50%" },
  },
  {
    kind: "feature",
    photo: { src: `${dir}/sky-lounge-2600.webp`, width: 2600, height: 1239, alt: "Resident lounge with billiards table and fireplace seating", position: "30% 50%" },
  },
];
