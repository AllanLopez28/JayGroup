import type { Metadata } from "next";
import { BuildingBlock } from "@/components/sections/retail/BuildingBlock";
import { CommercialList } from "@/components/sections/retail/CommercialList";
import { retail } from "@/lib/data/retail";
import styles from "@/components/sections/retail/Commercial.module.css";

const description =
  "Ground-floor and lower-level spaces across The Jay Group's buildings in Brooklyn and Manhattan, from storefronts to community facility space.";

export const metadata: Metadata = {
  title: "Retail & Commercial",
  description,
  openGraph: { title: "Retail & Commercial", description },
};

export default function CommercialPage() {
  return (
    <section id="commercial" className={`${styles.section} ${styles.listPage}`}>
      <div className={styles.listContainer}>
        <CommercialList statuses={retail.flatMap(({ spaces }) => spaces.map(({ status }) => status))}>
          {retail.map((building) => <BuildingBlock key={building.slug} building={building} />)}
        </CommercialList>
      </div>
    </section>
  );
}
