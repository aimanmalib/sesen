import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import en from "../locales/en.json";
import ms from "../locales/ms.json";

export const LANGS = ["en", "ms"] as const;
export type Lang = (typeof LANGS)[number];
type Messages = typeof en;
const MESSAGES: Record<Lang, Messages> = { en, ms };
const STORE_KEY = "sesen.lang";

/** Malay for browsers that ask for Malay first, English for everyone else (PRD 3.1). A saved choice wins. */
export function detectLang(saved: string | null, browser: readonly string[]): Lang {
  if (saved === "en" || saved === "ms") return saved;
  const first = (browser[0] ?? "").toLowerCase();
  return first === "ms" || first.startsWith("ms-") ? "ms" : "en";
}

/** Looks up a dotted key; fills `{name}` placeholders. A missing key shows the key, never an empty string. */
export function translate(lang: Lang, key: string, vars: Record<string, string | number> = {}): string {
  let node: unknown = MESSAGES[lang];
  for (const part of key.split(".")) {
    node = typeof node === "object" && node !== null ? (node as Record<string, unknown>)[part] : undefined;
  }
  const text = typeof node === "string" ? node : key;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? String(vars[name]) : whole));
}

interface I18n {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
}
const Ctx = createContext<I18n | null>(null);

function readSaved(): string | null {
  try {
    return localStorage.getItem(STORE_KEY);
  } catch {
    return null;
  }
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => detectLang(readSaved(), navigator.languages ?? [navigator.language]));
  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      localStorage.setItem(STORE_KEY, next);
    } catch {
      /* private mode: the choice lasts for this visit only */
    }
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const value = useMemo<I18n>(() => ({ lang, setLang, t: (key, vars) => translate(lang, key, vars) }), [lang, setLang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useT(): I18n {
  const v = useContext(Ctx);
  if (!v) throw new Error("useT outside I18nProvider");
  return v;
}
