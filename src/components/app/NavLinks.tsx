"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import styles from "./shell.module.css";

const items = [
  { href: "", label: "Overview" },
  { href: "/projects", label: "Projects" },
  { href: "/commitments", label: "Commitments" },
  { href: "/ledger", label: "Ledger" },
  { href: "/budget", label: "Budget" },
  { href: "/settings", label: "Settings" },
  { href: "/api-keys", label: "API" },
];

function PendingDot() {
  const { pending } = useLinkStatus();
  return <span className={styles.navPending} data-on={pending || undefined} aria-hidden />;
}

export function NavLinks({ base, badges }: { base: string; badges: Record<string, string> }) {
  const pathname = usePathname();
  return (
    <nav className={styles.nav} aria-label="Tracker">
      {items.map((item) => {
        const href = `${base}${item.href}`;
        const active = item.href === "" ? pathname === base : pathname.startsWith(href);
        const badge = badges[item.href];
        return (
          <Link key={href} href={href} className={styles.navItem} aria-current={active ? "page" : undefined}>
            <span>{item.label}</span>
            <PendingDot />
            {badge && <span className={styles.navBadge}>{badge}</span>}
          </Link>
        );
      })}
    </nav>
  );
}

/** Same labels and spacing as the real nav, for the prerendered shell before the tracker is known. */
export function NavPlaceholder() {
  return (
    <nav className={styles.nav} aria-hidden>
      {items.map((item) => (
        <span key={item.href} className={styles.navItem}>
          <span>{item.label}</span>
        </span>
      ))}
    </nav>
  );
}
