import { useEffect, useRef, useState } from "react";
import { useT } from "../lib/i18n";
import { loadPractice, sendPractice, type PracticeResult, type PracticeView } from "../lib/practice";
import { answered, codeOf, emptyAnswer, type ItemAnswer, type Kind } from "../lib/task";
import { useStepTop } from "../lib/step-top";
import { TaskItemView } from "./TaskItemView";

/**
 * Four unpaid practice items before a worker's first task of a kind (PRD 7). Nothing is locked or paid here; a
 * pass at the config mark opens paid tasks of this kind, and the worker sees which items were wrong.
 */
export function PracticePanel({ kind, need, onPassed, onClose }: { kind: Kind; need: number; onPassed: () => void; onClose: () => void }) {
  const { t } = useT();
  const [view, setView] = useState<PracticeView | null>(null);
  const [values, setValues] = useState<ItemAnswer[]>([]);
  const [at, setAt] = useState(0);
  const [result, setResult] = useState<PracticeResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  useStepTop(panel, `${view ? "items" : "loading"} ${at} ${result ? "result" : ""}`);

  useEffect(() => {
    let live = true;
    loadPractice(kind)
      .then((v) => {
        if (!live) return;
        setView(v);
        setValues(v.items.map(() => emptyAnswer(kind)));
      })
      .catch((e: unknown) => live && setError(codeOf(e)));
    return () => {
      live = false;
    };
  }, [kind]);

  const again = () => {
    setResult(null);
    setAt(0);
    setValues((v) => v.map(() => emptyAnswer(kind)));
  };
  const send = async () => {
    setBusy(true);
    try {
      setResult(await sendPractice(kind, values));
    } catch (e) {
      setError(codeOf(e));
    } finally {
      setBusy(false);
    }
  };

  const total = view?.items.length ?? 0;
  const item = view?.items[at];
  const value = values[at] ?? emptyAnswer(kind);

  return (
    <div ref={panel} className="job-body practice" data-kind={kind}>
      <p className="job-practice-title">{t("practice.title", { kind: t(`task.kinds.${kind}`) })}</p>
      <p className="quiet">{t("practice.lead", { total: total || 4, need })}</p>

      {error && (
        <p className="form-error" role="alert">
          {t("practice.error")}
        </p>
      )}

      {!result && item && (
        <>
          <p className="small mono quiet">{t("practice.count", { n: at + 1, total })}</p>
          <TaskItemView kind={kind} content={item.content} value={value} onChange={(v) => setValues((all) => all.map((x, i) => (i === at ? v : x)))} />
          <div className="job-actions">
            {at < total - 1 ? (
              <button type="button" className="btn btn-primary" disabled={!answered(kind, value)} onClick={() => setAt(at + 1)}>
                {t("practice.next")}
              </button>
            ) : (
              <button type="button" className="btn btn-primary" disabled={!answered(kind, value) || busy} onClick={() => void send()}>
                {t("practice.send")}
              </button>
            )}
            <button type="button" className="job-leave" onClick={onClose}>
              {t("practice.close")}
            </button>
          </div>
        </>
      )}

      {result && (
        <>
          <p className="job-practice-score" role="status">
            {t(result.passed ? "practice.passed" : "practice.failed", { score: result.score, total: result.total, need })}
          </p>
          <ol className="job-cells" aria-label={t("practice.marks")}>
            {result.right.map((ok, i) => (
              <li key={i} className="job-cell" data-on={ok} data-wrong={!ok}>
                <span className="visually-hidden">{t(ok ? "practice.right" : "practice.wrong", { n: i + 1 })}</span>
              </li>
            ))}
          </ol>
          {result.passed ? (
            <button type="button" className="btn btn-primary" onClick={onPassed}>
              {t("practice.start")}
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={again}>
              {t("practice.again")}
            </button>
          )}
        </>
      )}
    </div>
  );
}
