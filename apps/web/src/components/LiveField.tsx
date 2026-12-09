import type { LivePayment } from "../lib/live";

/**
 * The proof wall's field: one sen cell per locked task, newest first (the hero's motif, now with real data).
 * A cell that arrived since the last poll plays one entrance; the rest stay still.
 */
export function LiveField({ payments, fresh, label }: { payments: LivePayment[]; fresh: ReadonlySet<string>; label: string }) {
  return (
    <div className="live-field" role="img" aria-label={label}>
      {payments.map((p) => (
        <span key={p.paymentHash} className="live-cell" data-result={p.result} data-new={fresh.has(p.paymentHash) || undefined} />
      ))}
    </div>
  );
}
