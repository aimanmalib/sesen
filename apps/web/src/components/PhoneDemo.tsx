import { useEffect, useState } from "react";
import run from "../content/hero-run.json";
import { formatCkb, usePublicConfig } from "../lib/config";
import { useT } from "../lib/i18n";
import { prefersReducedMotion } from "../lib/motion";

type Phase = { id: "locked" } | { id: "answering"; done: number } | { id: "paid" };

async function exampleHash(): Promise<string> {
  const bytes = new TextEncoder().encode(run.exampleHashInput);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return [...digest].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const short = (hash: string) => (hash ? `0x${hash.slice(0, 10)}…${hash.slice(-8)}` : "");

/** The worker's task card playing one example run: locked, five judgments, paid. Plays once; reduced motion shows the end. */
export function PhoneDemo() {
  const { t, lang } = useT();
  const config = usePublicConfig();
  const total = config?.pertimbangan_setiap_tugasan ?? 5;
  const [phase, setPhase] = useState<Phase>(() => (prefersReducedMotion() ? { id: "paid" } : { id: "locked" }));
  const [hash, setHash] = useState("");

  useEffect(() => {
    let live = true;
    void exampleHash().then((h) => live && setHash(h));
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (phase.id === "paid") return;
    const wait = phase.id === "locked" ? run.lockedMs : run.judgmentMs;
    const timer = window.setTimeout(() => {
      setPhase((p) => {
        if (p.id === "locked") return { id: "answering", done: 1 };
        if (p.id === "answering" && p.done < total) return { id: "answering", done: p.done + 1 };
        return { id: "paid" };
      });
    }, wait);
    return () => window.clearTimeout(timer);
  }, [phase, total]);

  const done = phase.id === "paid" ? total : phase.id === "answering" ? phase.done : 0;
  const words = t("phone.sentence").split(" ");
  const amount = config ? formatCkb(config.bayaran_tugasan_ckb, lang) : "";

  return (
    <figure className="device" aria-label={t("phone.label")}>
      <div className="phone">
        <div className="phone-screen" data-phase={phase.id}>
          <div className="task-card">
            <div className="task-head">
              <span className="state-pill" aria-live="polite">
                {phase.id === "paid" ? t("phone.paid") : t("phone.locked")}
              </span>
              <span className="amount mono">{amount}</span>
            </div>
            <div className="lock-bar" aria-hidden="true">
              <span style={{ transform: `scaleX(${done / total})` }} />
            </div>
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
              <p className="task-count mono">{t("phone.answering", { done, total })}</p>
              <div className="stamp" aria-hidden={phase.id !== "paid"}>
                {t("phone.paid")}
              </div>
            </div>
          </div>
        </div>
      </div>
      <figcaption className="quiet small">{t("phone.example")}</figcaption>
    </figure>
  );
}
