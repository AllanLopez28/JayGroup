import type { ReactNode } from "react";
import styles from "./Commercial.module.css";

/** Heading of /commercial, kept short so the first building fits on the same screen, then the building blocks. */
export function CommercialList({ children }: { children: ReactNode }) {
  return (
    <>
      <header className={styles.listHeader}>
        <h1 className={`h-l ${styles.listTitle} ${styles.enter}`}>Space for <em>neighborhood business</em></h1>
        <p className={`${styles.lede} ${styles.enter}`}>
          Ground-floor and lower-level spaces across our buildings, from storefronts on Atlantic Avenue to community facility space in Hamilton Heights.
        </p>
      </header>
      <div className={styles.inventory}>{children}</div>
    </>
  );
}
