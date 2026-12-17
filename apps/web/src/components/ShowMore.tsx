import { useState } from "react";

/** Rows of a long list, `step` at a time: the rows to render now and how to ask for the next ones. */
export function useRows<T>(all: readonly T[], step: number): { rows: readonly T[]; more: (() => void) | null } {
  const [pages, setPages] = useState(1);
  const shown = pages * step;
  return { rows: all.slice(0, shown), more: shown < all.length ? () => setPages((n) => n + 1) : null };
}

/** The button under such a list; nothing once every row is there. */
export function ShowMore({ more, label }: { more: (() => void) | null; label: string }) {
  if (!more) return null;
  return (
    <button type="button" className="btn btn-secondary show-more" onClick={more}>
      {label}
    </button>
  );
}
