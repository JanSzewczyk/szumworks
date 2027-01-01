import * as React from "react";

export const Theme = {
  DARK: "dark",
  LIGHT: "light",
  SYSTEM: "system"
} as const;

export type Theme = (typeof Theme)[keyof typeof Theme];

const STORAGE_KEY = "szumworks.theme";

export function parseTheme(value: unknown): Theme {
  return Object.values(Theme).find((theme) => theme === value) ?? Theme.SYSTEM;
}

export function isDark(theme: Theme, systemIsDark: boolean): boolean {
  return theme === Theme.SYSTEM ? systemIsDark : theme === Theme.DARK;
}

function stored(): Theme {
  try {
    return parseTheme(localStorage.getItem(STORAGE_KEY));
  } catch {
    return Theme.SYSTEM;
  }
}

let current: Theme = Theme.SYSTEM;
const listeners = new Set<() => void>();

function darkScheme(): MediaQueryList {
  return window.matchMedia("(prefers-color-scheme: dark)");
}

function apply(): void {
  document.documentElement.classList.toggle("dark", isDark(current, darkScheme().matches));
  for (const listener of listeners) listener();
}

/** Applies the stored choice. Call it before the first render, so the page never shows the other theme first. */
export function startTheme(): void {
  function read(): void {
    current = stored();
    apply();
  }
  read();
  darkScheme().addEventListener("change", apply);
  /** Another tab changed it. */
  window.addEventListener("storage", read);
}

/** The choice belongs to this browser, so it is kept here and not on the server. */
export function setTheme(theme: Theme): void {
  current = theme;
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    /** Storage can be blocked; the choice then lasts until the page is closed. */
  }
  apply();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useTheme(): Theme {
  return React.useSyncExternalStore(subscribe, () => current);
}
