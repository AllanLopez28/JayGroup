import type { CommercialBuilding } from "@/lib/types";
import { FilteredBlock, FilteredCount } from "./CommercialList";
import { formatSf } from "./formatSf";
import { SpaceCard } from "./SpaceCard";
import { SpaceCarousel } from "./SpaceCarousel";
import styles from "./Commercial.module.css";

function AreaStat({ label, area }: { label: string; area: CommercialBuilding["totalSf"] }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd data-text={area.value === null || undefined}>{formatSf(area)}{area.value !== null && <small>SF</small>}</dd>
    </div>
  );
}

export function BuildingBlock({ building }: { building: CommercialBuilding }) {
  const titleId = `commercial-${building.slug}-title`;
  const statuses = building.spaces.map(({ status }) => status);
  const above = building.homes
    ? `${building.homes} homes${building.stories ? ` · ${building.stories} stories` : ""}`
    : undefined;

  return (
    <FilteredBlock id={building.slug} statuses={statuses} className={styles.building} aria-labelledby={titleId}>
      <header className={styles.buildingHeader}>
        <h2 id={titleId} className={styles.buildingTitle}>
          {building.name} <span>· <FilteredCount statuses={statuses} /></span>
        </h2>
      </header>
      <SpaceCarousel
        label={`Spaces in ${building.name}`}
        buildingName={building.name}
        slides={building.spaces.map((space) => ({
          key: space.slug,
          status: space.status,
          card: <SpaceCard building={building} space={space} />,
        }))}
      />
      <dl className={styles.buildingStats}>
        <AreaStat label="Commercial" area={building.totalSf} />
        <AreaStat label="Available now" area={building.availableSf} />
        {(building.developmentNote || above) && (
          <div>
            <dt>{building.developmentNote ? "Status" : "Above"}</dt>
            <dd data-text>{building.developmentNote ?? above}</dd>
          </div>
        )}
      </dl>
    </FilteredBlock>
  );
}
