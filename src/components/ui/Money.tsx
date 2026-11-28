import { formatCents } from "@/lib/money";
import styles from "./ui.module.css";

export function Money({ cents, whole, signed, tone }: { cents: number; whole?: boolean; signed?: boolean; tone?: boolean }) {
  const sign = !tone ? undefined : cents > 0 && signed ? "in" : cents < 0 ? "neg" : undefined;
  return (
    <span className={styles.money} data-sign={sign}>
      {formatCents(cents, { whole, signed })}
    </span>
  );
}
