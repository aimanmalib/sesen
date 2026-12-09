import { useCallback, useEffect, useState } from "react";

/**
 * The judge guide (PRD 12 M4): open by itself on the first visit, one row once the judge picks a step or folds it,
 * gone once hidden. The state lives in this browser only; the footer opens it again.
 */
export type GuideMode = "open" | "row" | "hidden";
const KEY = "sesen.guide";
const EVENT = "sesen:guide";
const MODES: readonly GuideMode[] = ["open", "row", "hidden"];

function read(): GuideMode {
  try {
    const v = localStorage.getItem(KEY) as GuideMode | null;
    return v && MODES.includes(v) ? v : "open";
  } catch {
    return "open";
  }
}

export function setGuideMode(mode: GuideMode): void {
  try {
    localStorage.setItem(KEY, mode);
  } catch {
    /* private mode: the choice lasts for this page only */
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: mode }));
}

export function useGuideMode(): [GuideMode, (mode: GuideMode) => void] {
  const [mode, setMode] = useState(read);
  useEffect(() => {
    const on = (e: Event) => setMode((e as CustomEvent<GuideMode>).detail);
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  const set = useCallback((m: GuideMode) => setGuideMode(m), []);
  return [mode, set];
}

/** Phone widths, where the open guide starts as one row so the hero stays on the first screen (same width as guide.css). */
const PHONE = "(max-width: 699px)";

export function usePhoneWidth(): boolean {
  const query = () => typeof window.matchMedia === "function" && window.matchMedia(PHONE).matches;
  const [phone, setPhone] = useState(query);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const list = window.matchMedia(PHONE);
    const on = () => setPhone(list.matches);
    list.addEventListener("change", on);
    return () => list.removeEventListener("change", on);
  }, []);
  return phone;
}
