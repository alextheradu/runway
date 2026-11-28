import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import styles from "./ui.module.css";

type Variant = "primary" | "ghost" | "quiet" | "danger";
type Size = "sm" | "md" | "lg";

export function buttonClass({ variant = "ghost", size = "md", iconOnly = false }: { variant?: Variant; size?: Size; iconOnly?: boolean } = {}) {
  return [
    styles.button,
    variant !== "ghost" && styles[variant],
    size !== "md" && styles[size],
    iconOnly && styles.iconOnly,
  ]
    .filter(Boolean)
    .join(" ");
}

type Common = { variant?: Variant; size?: Size; iconOnly?: boolean; children: ReactNode };

export function Button({ variant, size, iconOnly, className, ...props }: Common & ComponentProps<"button">) {
  return <button type="button" {...props} className={[buttonClass({ variant, size, iconOnly }), className].filter(Boolean).join(" ")} />;
}

export function ButtonLink({ variant, size, iconOnly, className, ...props }: Common & ComponentProps<typeof Link>) {
  return <Link {...props} className={[buttonClass({ variant, size, iconOnly }), className].filter(Boolean).join(" ")} />;
}
