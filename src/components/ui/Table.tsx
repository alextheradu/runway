import type { ComponentProps } from "react";
import styles from "./ui.module.css";

export function Table(props: ComponentProps<"table">) {
  return (
    <div className={styles.tableWrap}>
      <table {...props} className={[styles.table, props.className].filter(Boolean).join(" ")} />
    </div>
  );
}

export const numClass = styles.num;
