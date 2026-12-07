import { Container } from "@/components/ui/Container";
import { retail } from "@/lib/data/retail";
import { RetailInventory } from "./retail/RetailInventory";
import styles from "./retail/Commercial.module.css";

export function Retail() {
  return (
    <section id="retail" aria-labelledby="retail-heading" className={styles.section}>
      <Container className={styles.listContainer}>
        <RetailInventory buildings={retail} />
      </Container>
    </section>
  );
}
