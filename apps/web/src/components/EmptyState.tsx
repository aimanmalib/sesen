import type { ReactNode } from "react";

/**
 * Empty and error states share one drawing: the proof wall's row of pay squares with nothing in them yet. An empty
 * state leaves one square waiting for the first payment; an error state marks the row as out of reach.
 */
export function EmptyState({ kind = "empty", children }: { kind?: "empty" | "error"; children: ReactNode }) {
  return (
    <div className="empty-state" data-kind={kind} role={kind === "error" ? "alert" : undefined}>
      <svg className="empty-art" viewBox="0 0 120 24" width="120" height="24" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <rect key={i} x={i * 24 + 2} y="2" width="20" height="20" rx="3" className={i === 0 ? "empty-next" : "empty-slot"} />
        ))}
        {kind === "error" && <path d="M4 20 L116 4" className="empty-cut" />}
      </svg>
      <div className="empty-body">{children}</div>
    </div>
  );
}
