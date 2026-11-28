import { Avatar } from "@/components/ui/Avatar";
import styles from "./shell.module.css";
import { ThemePicker } from "./ThemePicker";

export function UserMenu({ name, email, slackId }: { name: string | null; email: string; slackId?: string | null }) {
  return (
    <div className={styles.user}>
      <Avatar slackId={slackId} label={name ?? email} />
      <span className={styles.userText}>
        <span className={styles.userName}>{name ?? email.split("@")[0]}</span>
        <span className={styles.userEmail}>{email}</span>
      </span>
      <ThemePicker />
      <form action="/auth/logout" method="post">
        <button type="submit" className={styles.themeToggle} aria-label="Sign out" title="Sign out">
          <span aria-hidden>⏻</span>
        </button>
      </form>
    </div>
  );
}
