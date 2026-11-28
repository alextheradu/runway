"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./shell.module.css";

export function NavLinks({ base, items }: { base: string; items: { href: string; label: string; badge?: string }[] }) {
  const pathname = usePathname();
  return (
    <nav className={styles.nav} aria-label="Tracker">
      {items.map((item) => {
        const href = `${base}${item.href}`;
        const active = item.href === "" ? pathname === base : pathname.startsWith(href);
        return (
          <Link key={href} href={href} className={styles.navItem} aria-current={active ? "page" : undefined}>
            <span>{item.label}</span>
            {item.badge && <span className={styles.navBadge}>{item.badge}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
