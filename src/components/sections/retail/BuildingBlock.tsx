import type { CommercialBuilding } from "@/lib/types";
import { InView } from "./InView";
import { SpaceCard } from "./SpaceCard";
import { SpaceCarousel } from "./SpaceCarousel";
import styles from "./Commercial.module.css";

/** One building: its name and a row of large photo cards. Buildings with a single space sit two per row. */
export function BuildingBlock({ building }: { building: CommercialBuilding }) {
  const titleId = `commercial-${building.slug}-title`;

  return (
    <InView
      as="article"
      id={building.slug}
      className={styles.building}
      data-single={building.spaces.length === 1 || undefined}
      aria-labelledby={titleId}
    >
      <SpaceCarousel
        title={<h2 id={titleId} className={styles.buildingTitle}>{building.name}</h2>}
        buildingName={building.name}
        slides={building.spaces.map((space) => ({
          key: space.slug,
          card: <SpaceCard building={building} space={space} />,
        }))}
      />
    </InView>
  );
}
