import { useEffect, useState } from "react";
import run from "../content/hero-run.json";
import { formatCkb, usePublicConfig } from "../lib/config";
import { useT } from "../lib/i18n";
import type { LiveState } from "../lib/live";
import { prefersReducedMotion } from "../lib/motion";
import { Mark } from "./Mark";

const SHANNONS = 100_000_000;

type Phase = { id: "locked" } | { id: "answering"; done: number } | { id: "paid" };

async function exampleHash(): Promise<string> {
  const bytes = new TextEncoder().encode(run.exampleHashInput);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return [...digest].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const short = (hash: string) => (hash ? `0x${hash.slice(0, 10)}…${hash.slice(-8)}` : "");

/**
 * The worker's task card replaying the latest paid task from /api/live (its amount, payment hash and settle time):
 * locked, five judgments, paid. Plays once; reduced motion shows the end. With no answer within liveWaitMs, or no paid
 * task in it, the card plays an example and says so. The question on the card is a sample either way.
 */
export function PhoneDemo({ live }: { live: LiveState }) {
  const { t, lang } = useT();
  const config = usePublicConfig();
  const total = config?.pertimbangan_setiap_tugasan ?? 5;
  const [phase, setPhase] = useState<Phase>(() => (prefersReducedMotion() ? { id: "paid" } : { id: "locked" }));
  const [example, setExample] = useState("");
  const [waited, setWaited] = useState(false);
  const latest = live.view?.payments.find((p) => p.result === "paid");
  const waiting = !latest && !live.view && !live.offline && !waited;

  useEffect(() => {
    const timer = window.setTimeout(() => setWaited(true), run.liveWaitMs);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    let mounted = true;
    void exampleHash().then((h) => mounted && setExample(h));
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (waiting || phase.id === "paid") return;
    const wait = phase.id === "locked" ? run.lockedMs : run.judgmentMs;
    const timer = window.setTimeout(() => {
      setPhase((p) => {
        if (p.id === "locked") return { id: "answering", done: 1 };
        if (p.id === "answering" && p.done < total) return { id: "answering", done: p.done + 1 };
        return { id: "paid" };
      });
    }, wait);
    return () => window.clearTimeout(timer);
  }, [phase, total, waiting]);

  const shown = waiting ? "locked" : phase.id;
  const done = shown === "paid" ? total : phase.id === "answering" ? phase.done : 0;
  const words = t("phone.sentence").split(" ");
  const num = (n: number) => new Intl.NumberFormat(lang === "ms" ? "ms-MY" : "en-GB").format(n);
  const amount = latest ? formatCkb(latest.amount / SHANNONS, lang) : config && !waiting ? formatCkb(config.bayaran_tugasan_ckb, lang) : "";
  const hash = latest ? latest.paymentHash.replace(/^0x/, "") : waiting ? "" : example;
  const settled = shown === "paid" && latest && latest.settleMs !== null ? t("phone.settled", { ms: num(latest.settleMs) }) : null;
  const caption = latest ? t(latest.automated ? "phone.liveScripted" : "phone.live") : waiting ? "" : t("phone.example");

  return (
    <figure className="device" aria-label={t(latest ? "phone.labelLive" : "phone.label")} aria-busy={waiting}>
      <div className="phone">
        <div className="phone-screen" data-phase={shown}>
          <div className="phone-bar">
            <span className="phone-brand">
              <Mark size={20} />
              Sesen
            </span>
            <span className="mono quiet">{live.view ? t("phone.barPaid", { n: num(live.view.totals.paid) }) : t("phone.network")}</span>
          </div>
          <div className="task-card">
            <div className="task-head">
              <span className="state-pill" aria-live="polite">
                {shown === "paid" ? t("phone.paid") : t("phone.locked")}
              </span>
              <span className="amount mono">{amount}</span>
            </div>
            <div className="lock-bar" aria-hidden="true">
              <span style={{ transform: `scaleX(${done / total})` }} />
            </div>
            <p className="task-note small">{t("phone.lockedNote")}</p>
            <p className="task-hash mono">
              <span className="quiet">{t("phone.hash")}</span> {short(hash)}
            </p>
            <p className="task-q">{t("phone.task")}</p>
            <p className="task-sentence">
              {words.map((w, i) => (
                <span key={i} className={run.englishWordIndexes.includes(i) && done > 0 ? "word tapped" : "word"}>
                  {w}
                </span>
              ))}
            </p>
            <div className="task-foot">
              <p className="task-count mono">{settled ?? t("phone.answering", { done, total })}</p>
              <div className="stamp" aria-hidden={shown !== "paid"}>
                {t("phone.paid")}
              </div>
            </div>
          </div>
        </div>
      </div>
      <figcaption className="quiet small">{caption}</figcaption>
    </figure>
  );
}
