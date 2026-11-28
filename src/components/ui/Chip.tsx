import type { ReactNode } from "react";
import styles from "./ui.module.css";

export type Tone = "neutral" | "ok" | "warn" | "danger" | "accent" | "red" | "orange" | "yellow" | "green" | "cyan" | "blue" | "purple" | "slate";

const toneVar: Record<Tone, string> = {
  neutral: "var(--text-2)",
  ok: "var(--ok)",
  warn: "var(--warn)",
  danger: "var(--danger)",
  accent: "var(--primary)",
  red: "var(--red)",
  orange: "var(--orange)",
  yellow: "var(--yellow)",
  green: "var(--green)",
  cyan: "var(--cyan)",
  blue: "var(--blue)",
  purple: "var(--purple)",
  slate: "var(--slate)",
};

export function Chip({ tone = "neutral", dashed, dot, children }: { tone?: Tone; dashed?: boolean; dot?: boolean; children: ReactNode }) {
  return (
    <span className={styles.chip} style={{ "--tone": toneVar[tone] } as React.CSSProperties} data-dashed={dashed || undefined}>
      {dot && <span className={styles.dot} aria-hidden />}
      {children}
    </span>
  );
}

export const colorVar = (tone: Tone) => toneVar[tone];
