import type { ReactNode } from "react";
import styles from "./ui.module.css";

export function Panel({
  title,
  hint,
  action,
  children,
  className,
  bodyClassName,
}: {
  title?: ReactNode;
  hint?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={[styles.panel, className].filter(Boolean).join(" ")}>
      {(title || action) && (
        <header className={styles.panelHead}>
          <div>
            {title && <h2 className={styles.panelTitle}>{title}</h2>}
            {hint && <p className={styles.panelHint}>{hint}</p>}
          </div>
          {action}
        </header>
      )}
      <div className={[styles.panelBody, bodyClassName].filter(Boolean).join(" ")}>{children}</div>
    </section>
  );
}
