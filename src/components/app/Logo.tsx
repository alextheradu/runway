import Link from "next/link";
import styles from "./shell.module.css";

export function Logo({ href = "/trackers" }: { href?: string }) {
  return (
    <Link href={href} className={styles.logo} aria-label="runway home">
      <svg className={styles.logoMark} viewBox="0 0 32 32" aria-hidden>
        <rect x="3" y="7" width="26" height="18" rx="6" fill="var(--primary)" />
        <path d="M8 16h3.5M14.25 16h3.5M20.5 16H24" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
      <span className={styles.logoText}>runway</span>
    </Link>
  );
}
