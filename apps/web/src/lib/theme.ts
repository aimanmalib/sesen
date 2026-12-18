import { useCallback, useEffect, useState } from "react";

export type Theme = "dark" | "light";
const STORE_KEY = "sesen.theme";
/** The query the first paint in index.html also reads; keep the two in step. */
const SYSTEM_DARK = "(prefers-color-scheme: dark)";
const SYSTEM_LIGHT = "(prefers-color-scheme: light)";

function stored(): Theme | null {
  try {
    const value = localStorage.getItem(STORE_KEY);
    return value === "light" || value === "dark" ? value : null;
  } catch {
    return null;
  }
}

function matches(query: string): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia(query).matches;
}

/**
 * The visitor's saved choice wins. Without one, the page follows the system: light only when the system asks for
 * light; a system that prefers dark, or states no preference, gets the dark default (PRD K-14, ADR 0039).
 */
export function systemTheme(): Theme {
  if (matches(SYSTEM_DARK)) return "dark";
  return matches(SYSTEM_LIGHT) ? "light" : "dark";
}

export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(() => stored() ?? systemTheme());
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const media = window.matchMedia(SYSTEM_DARK);
    const follow = () => {
      if (stored() === null) setTheme(systemTheme());
    };
    media.addEventListener("change", follow);
    return () => media.removeEventListener("change", follow);
  }, []);
  const toggle = useCallback(() => {
    setTheme((now) => {
      const next: Theme = now === "dark" ? "light" : "dark";
      try {
        localStorage.setItem(STORE_KEY, next);
      } catch {
        /* the choice lasts for this visit only */
      }
      return next;
    });
  }, []);
  return [theme, toggle];
}
