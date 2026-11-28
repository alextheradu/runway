import styles from "./shell.module.css";
import { ThemeToggle } from "./ThemeToggle";

export function UserMenu({ name, email }: { name: string | null; email: string }) {
  const initials = (name ?? email)
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
  return (
    <div className={styles.user}>
      <span className={styles.avatar} aria-hidden>
        {initials}
      </span>
      <span className={styles.userText}>
        <span className={styles.userName}>{name ?? email.split("@")[0]}</span>
        <span className={styles.userEmail}>{email}</span>
      </span>
      <ThemeToggle />
      <form action="/auth/logout" method="post">
        <button type="submit" className={styles.themeToggle} aria-label="Sign out" title="Sign out">
          <span aria-hidden>⏻</span>
        </button>
      </form>
    </div>
  );
}
