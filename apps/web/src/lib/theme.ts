import { useCallback, useEffect, useState } from "react";

export type Theme = "dark" | "light";
const STORE_KEY = "sesen.theme";

/** Dark is the product default (PRD K-14); light is the visitor's explicit choice and is remembered. */
export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      return localStorage.getItem(STORE_KEY) === "light" ? "light" : "dark";
    } catch {
      return "dark";
    }
  });
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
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
