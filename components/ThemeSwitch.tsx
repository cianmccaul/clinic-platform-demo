"use client";

import { useEffect, useSyncExternalStore } from "react";

/**
 * Light, Dark or Auto (follows the device), for the patient pages and the dashboard alike. The choice is kept in this
 * browser (localStorage) and applied as <html data-theme="light|dark">, which app/tokens.css, the dashboard's hq.css
 * and the stock shop's stock.css read. THEME_SCRIPT runs in <head> before the page paints, so there's no flash of the
 * wrong colours; Auto follows the device live.
 */
export type ThemeChoice = "light" | "dark" | "system";

/** Kept as it was (the dashboard's key), so a choice made before still counts, and the screenshot scripts set it. */
export const THEME_KEY = "northbank-hq-theme";

/** The same rule as apply() below, inline in <head> (app/layout.tsx), before anything paints. */
export const THEME_SCRIPT = `(function(){var d=document.documentElement,m=window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)");function a(){var p=null;try{p=localStorage.getItem("${THEME_KEY}")}catch(e){}d.dataset.theme=p==="light"||p==="dark"?p:m&&m.matches?"dark":"light"}a();m&&m.addEventListener&&m.addEventListener("change",a)})();`;

const listeners = new Set<() => void>();
function read(): ThemeChoice {
  try {
    const t = localStorage.getItem(THEME_KEY);
    return t === "light" || t === "dark" ? t : "system";
  } catch {
    return "system";
  }
}
function apply() {
  const choice = read();
  const dark = choice === "dark" || (choice === "system" && window.matchMedia?.("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}
function choose(t: ThemeChoice) {
  try {
    if (t === "system") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, t);
  } catch {}
  apply();
  listeners.forEach((l) => l());
}
function subscribe(l: () => void) {
  listeners.add(l);
  // Another tab changed it.
  const onStorage = (e: StorageEvent) => {
    if (e.key !== THEME_KEY) return;
    apply();
    l();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * Applies the choice once the page is running, for any response whose <head> didn't run THEME_SCRIPT (a 404 thrown by
 * a layout), and keeps Auto following the device. Rendered once, in the root layout.
 */
export function ThemeSync() {
  useEffect(() => {
    apply();
    const m = window.matchMedia?.("(prefers-color-scheme: dark)");
    m?.addEventListener?.("change", apply);
    return () => m?.removeEventListener?.("change", apply);
  }, []);
  return null;
}

/** The choice, and a way to change it. "system" on the server (it can't see this browser's choice). */
export function useThemeChoice() {
  const theme = useSyncExternalStore(subscribe, read, () => "system" as ThemeChoice);
  return [theme, choose] as const;
}

const OPTIONS: { value: ThemeChoice; label: string; icon: string }[] = [
  { value: "light", label: "Light", icon: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" },
  { value: "dark", label: "Dark", icon: "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" },
  { value: "system", label: "Auto", icon: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 3v18" },
];

/**
 * Three buttons, each an icon and its word: Light · Dark · Auto, the one in use pressed. `compact` hides the words on
 * narrow screens (the patient pages' header on a phone); they stay as each button's name for screen readers.
 * `collapse`: on narrow screens, one button instead, showing the choice in use, that moves to the next (the dashboard's
 * crowded top bar on a phone; the full switch is in the menu there).
 */
export function ThemeSwitch({ compact = false, collapse = false, className = "" }: { compact?: boolean; collapse?: boolean; className?: string }) {
  const [theme, setTheme] = useThemeChoice();
  const i = OPTIONS.findIndex((o) => o.value === theme);
  const now = OPTIONS[i];
  const next = OPTIONS[(i + 1) % OPTIONS.length];
  const group = (
    <div className={`theme-switch${compact || collapse ? " is-compact" : ""}${collapse ? " is-collapsible" : ""}${className ? ` ${className}` : ""}`} role="group" aria-label="Colours">
      {OPTIONS.map((o) => (
        <button
          key={o.value}
          type="button"
          className="theme-switch-option"
          aria-pressed={theme === o.value}
          title={o.value === "system" ? "Auto: follow this device's light or dark setting" : `${o.label} colours`}
          onClick={() => setTheme(o.value)}
        >
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
            <path d={o.icon} />
          </svg>
          <span className="theme-switch-label">{o.label}</span>
        </button>
      ))}
    </div>
  );
  if (!collapse) return group;
  return (
    <>
      {group}
      <button
        type="button"
        className={`theme-switch-cycle${className ? ` ${className}` : ""}`}
        aria-label={`Colours: ${now.label}. Switch to ${next.label}.`}
        title={`Colours: ${now.label}. Press for ${next.label}.`}
        onClick={() => setTheme(next.value)}
      >
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
          <path d={now.icon} />
        </svg>
      </button>
    </>
  );
}
