"use client";

import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { applyTheme, resolveTheme, themes, type Theme, type ThemeChoice } from "@/lib/themes";
import styles from "./shell.module.css";
import { useDismiss } from "./useDismiss";

const subscribe = (callback: () => void) => {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme-choice"] });
  return () => observer.disconnect();
};
const readChoice = () => (document.documentElement.dataset.themeChoice ?? "system") as ThemeChoice;

const groups = [...new Set(themes.map((theme) => theme.group))];

function Swatch({ theme }: { theme: Pick<Theme, "swatch"> }) {
  const [bg, surface, accent] = theme.swatch;
  return (
    <span className={styles.swatch} style={{ background: `linear-gradient(135deg, ${bg} 50%, ${surface} 50%)` }} aria-hidden>
      <span style={{ background: accent }} />
    </span>
  );
}

const systemSwatch = { swatch: ["#f2f2f4", "#121217", "#d22e47"] as [string, string, string] };

export function ThemePicker() {
  const choice = useSyncExternalStore(subscribe, readChoice, () => "system" as ThemeChoice);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, close, root, button);

  // Follow the OS while "System" is picked.
  useEffect(() => {
    if (choice !== "system") return;
    const media = matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyTheme("system");
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [choice]);

  const pick = (next: ThemeChoice) => {
    applyTheme(next);
    setOpen(false);
    button.current?.focus();
  };

  const current = choice === "system" ? "System" : resolveTheme(choice, false).label;

  return (
    <div ref={root} className={styles.themeWrap}>
      <button
        ref={button}
        type="button"
        className={styles.themeToggle}
        aria-label={`Theme: ${current}`}
        title={`Theme: ${current}`}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
      >
        <span aria-hidden>◐</span>
      </button>
      {open && (
        <div id={menuId} className={styles.themeMenu} role="group" aria-label="Theme">
          <button type="button" className={styles.themeOption} aria-pressed={choice === "system"} onClick={() => pick("system")}>
            <Swatch theme={systemSwatch} />
            <span>System</span>
          </button>
          {groups.map((group) => (
            <div key={group} className={styles.themeGroup}>
              <span className={styles.themeGroupLabel}>{group}</span>
              {themes
                .filter((theme) => theme.group === group)
                .map((theme) => (
                  <button
                    key={theme.id}
                    type="button"
                    className={styles.themeOption}
                    aria-pressed={choice === theme.id}
                    onClick={() => pick(theme.id)}
                  >
                    <Swatch theme={theme} />
                    <span>{theme.label}</span>
                  </button>
                ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
