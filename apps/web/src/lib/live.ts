import { useEffect, useState } from "react";
import type { LiveView } from "../../../api/src/live-view";

export type { LivePayment, LiveResult, LiveView } from "../../../api/src/live-view";

export interface LiveState {
  view: LiveView | null;
  /** When the last answer arrived (ms); null before the first. */
  at: number | null;
  offline: boolean;
  /** Payment hashes that arrived since the previous poll (empty on the first one). */
  fresh: ReadonlySet<string>;
}

const FIRST_RETRY_MS = 5000;

/** Polls /api/live at the period the server names (config dinding.semak_ms); keeps the last view when a poll fails. */
export function useLive(): LiveState {
  const [state, setState] = useState<LiveState>({ view: null, at: null, offline: false, fresh: new Set() });
  useEffect(() => {
    let stop = false;
    let timer: number | undefined;
    const tick = async () => {
      let next = FIRST_RETRY_MS;
      try {
        const res = await fetch("/api/live", { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const view = (await res.json()) as LiveView;
        next = view.refreshMs;
        if (!stop) {
          setState((s) => {
            const known = s.view ? new Set(s.view.payments.map((p) => p.paymentHash)) : null;
            const fresh = new Set(known ? view.payments.map((p) => p.paymentHash).filter((h) => !known.has(h)) : []);
            return { view, at: Date.now(), offline: false, fresh };
          });
        }
      } catch {
        if (!stop) setState((s) => ({ ...s, offline: true }));
      }
      if (!stop) timer = window.setTimeout(() => void tick(), next);
    };
    void tick();
    return () => {
      stop = true;
      window.clearTimeout(timer);
    };
  }, []);
  return state;
}
