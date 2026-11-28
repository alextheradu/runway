/** Theme registry shared by the root layout's boot script and the theme picker. Colors live in app/themes.css. */

export type ThemeId =
  | "light"
  | "dark"
  | "amoled"
  | "latte"
  | "frappe"
  | "macchiato"
  | "mocha"
  | "nord"
  | "gruvbox"
  | "dracula"
  | "rose-pine"
  | "tokyo-night"
  | "solarized";

export type ThemeChoice = ThemeId | "system";

/** `swatch` is [background, surface, accent] for the picker preview. */
export type Theme = { id: ThemeId; label: string; group: string; dark: boolean; swatch: [string, string, string] };

export const themes: Theme[] = [
  { id: "light", label: "Light", group: "Runway", dark: false, swatch: ["#f2f2f4", "#ffffff", "#d22e47"] },
  { id: "dark", label: "Dark", group: "Runway", dark: true, swatch: ["#121217", "#18181f", "#ff4a63"] },
  { id: "amoled", label: "AMOLED", group: "Runway", dark: true, swatch: ["#000000", "#0a0a0a", "#ff4a63"] },
  { id: "latte", label: "Latte", group: "Catppuccin", dark: false, swatch: ["#e6e9ef", "#eff1f5", "#8839ef"] },
  { id: "frappe", label: "Frappé", group: "Catppuccin", dark: true, swatch: ["#232634", "#303446", "#ca9ee6"] },
  { id: "macchiato", label: "Macchiato", group: "Catppuccin", dark: true, swatch: ["#181926", "#24273a", "#c6a0f6"] },
  { id: "mocha", label: "Mocha", group: "Catppuccin", dark: true, swatch: ["#11111b", "#1e1e2e", "#cba6f7"] },
  { id: "nord", label: "Nord", group: "More", dark: true, swatch: ["#242933", "#2e3440", "#88c0d0"] },
  { id: "gruvbox", label: "Gruvbox", group: "More", dark: true, swatch: ["#1d2021", "#282828", "#fe8019"] },
  { id: "dracula", label: "Dracula", group: "More", dark: true, swatch: ["#21222c", "#282a36", "#bd93f9"] },
  { id: "rose-pine", label: "Rosé Pine", group: "More", dark: true, swatch: ["#191724", "#1f1d2e", "#eb6f92"] },
  { id: "tokyo-night", label: "Tokyo Night", group: "More", dark: true, swatch: ["#16161e", "#1a1b26", "#7aa2f7"] },
  { id: "solarized", label: "Solarized", group: "More", dark: false, swatch: ["#eee8d5", "#fdf6e3", "#268bd2"] },
];

export const storageKey = "theme";

const darkIds = themes.filter((theme) => theme.dark).map((theme) => theme.id);
const allIds = themes.map((theme) => theme.id);

/**
 * Runs in <head> before first paint. Sets data-theme (the resolved theme), data-theme-choice
 * (what the person picked, including "system") and the .dark class that dark themes build on.
 */
export const themeBootScript = `(function(){var ids=${JSON.stringify(allIds)},dark=${JSON.stringify(darkIds)},d=document.documentElement,c="system";try{c=localStorage.getItem(${JSON.stringify(storageKey)})||"system"}catch(e){}if(c!=="system"&&ids.indexOf(c)<0)c="system";var t=c==="system"?(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"):c;d.dataset.theme=t;d.dataset.themeChoice=c;d.classList.toggle("dark",dark.indexOf(t)>=0)})()`;

export function resolveTheme(choice: ThemeChoice, prefersDark: boolean): Theme {
  const id: ThemeId = choice === "system" ? (prefersDark ? "dark" : "light") : choice;
  return themes.find((theme) => theme.id === id) ?? themes[0];
}

export function applyTheme(choice: ThemeChoice) {
  const root = document.documentElement;
  const theme = resolveTheme(choice, matchMedia("(prefers-color-scheme: dark)").matches);
  root.dataset.theme = theme.id;
  root.dataset.themeChoice = choice;
  root.classList.toggle("dark", theme.dark);
  try {
    localStorage.setItem(storageKey, choice);
  } catch {}
}
