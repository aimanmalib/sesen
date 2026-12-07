/** Sesen mark: one coin with a slot cut through it, the pay held until the check opens it. Same drawing as brand/sesen-mark.svg. */
export function Mark({ size = 32, title }: { size?: number; title?: string }) {
  return (
    <svg
      className="mark"
      width={size}
      height={size}
      viewBox="0 0 32 32"
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <circle cx="16" cy="16" r="15" className="mark-coin" />
      <rect x="9" y="13.5" width="14" height="5" rx="2.5" className="mark-slot" />
    </svg>
  );
}
