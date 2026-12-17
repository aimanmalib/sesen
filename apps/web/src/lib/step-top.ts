import { useEffect, useRef, type RefObject } from "react";

/**
 * Brings the start of a step to the top of the screen, with the gap set by its `scroll-margin-top` (styles/work.css);
 * the site header is in the page flow, so nothing covers it. A step already wholly on the screen stays where it is.
 */
export function showTop(el: HTMLElement | null): void {
  if (!el) return;
  const box = el.getBoundingClientRect();
  if (box.top >= 0 && box.bottom <= window.innerHeight) return;
  el.scrollIntoView({ block: "start" });
}

/**
 * Calls showTop each time `step` changes, so a screen that replaced a longer one does not open with its title cut off.
 * null means "not known yet": the first known step after loading never scrolls.
 */
export function useStepTop(target: RefObject<HTMLElement | null>, step: string | null): void {
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (step === null || step === last.current) return;
    const first = last.current === null;
    last.current = step;
    if (!first) showTop(target.current);
  }, [target, step]);
}
