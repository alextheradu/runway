import type { ReactNode } from "react";
import styles from "./ui.module.css";

export function Field({ label, hint, htmlFor, children }: { label: ReactNode; hint?: ReactNode; htmlFor?: string; children: ReactNode }) {
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {hint && <p className={styles.hint}>{hint}</p>}
    </div>
  );
}

export function DollarInput(props: React.ComponentProps<"input">) {
  return (
    <span className={styles.prefixed}>
      <span aria-hidden>$</span>
      <input inputMode="decimal" autoComplete="off" placeholder="0.00" {...props} />
    </span>
  );
}

export function CheckRow({ children, hint, ...props }: React.ComponentProps<"input"> & { hint?: ReactNode }) {
  return (
    <label className={styles.checkRow}>
      <input type="checkbox" {...props} />
      <span>
        <span className={styles.label}>{children}</span>
        {hint && <span className={`${styles.hint} ${styles.block}`}>{hint}</span>}
      </span>
    </label>
  );
}

export function FormRow({ children }: { children: ReactNode }) {
  return <div className={styles.row}>{children}</div>;
}

export function FormFoot({ children }: { children: ReactNode }) {
  return <div className={styles.formFoot}>{children}</div>;
}

export function FormMessage({ state }: { state: { error?: string; message?: string } | null }) {
  if (state?.error)
    return (
      <p className={styles.message} data-tone="error" role="alert">
        {state.error}
      </p>
    );
  if (state?.message)
    return (
      <p className={styles.message} data-tone="ok" role="status">
        {state.message}
      </p>
    );
  return <span />;
}

export const formClass = styles.form;
