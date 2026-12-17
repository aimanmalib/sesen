import { shortHash } from "../lib/hash";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatCkb, type PublicConfig } from "../lib/config";
import { useT } from "../lib/i18n";
import { ApiError } from "../lib/api";
import { answered, beginTask, codeOf, emptyAnswer, KINDS, leaveOnHide, leaveTask, payMs, resumeTask, submitTask, taskErrorKey, type ItemAnswer, type Kind, type TaskConfig, type TaskView } from "../lib/task";
import { rememberBatchLink } from "../lib/batch-link";
import { useStepTop } from "../lib/step-top";
import { loadWorkerNode } from "../node/load";
import { PracticePanel } from "./PracticePanel";
import { TaskItemView } from "./TaskItemView";

type Phase = "idle" | "practice" | "locking" | "answering" | "checking" | "paid" | "failed" | "error";

/** Reasons the platform gives for an unpaid task (check rules, leaving, timeout). */
const REASONS = ["incomplete", "too_fast", "gold_wrong", "left", "timeout", "cancelled"];

function taskConfig(c: PublicConfig): TaskConfig {
  return { pollMs: c.tugasan.semak_ms, patienceMs: c.tugasan.sabar_s * 1000, expirySeconds: c.had_masa_tugasan_s, peer: { pubkey: c.nod.pubkey, address: c.nod.alamat_wss } };
}

/**
 * The worker's task card (PRD 3.1 step 3): locked for you with the payment hash, five judgments, then paid with
 * the settle time in ms, or not paid with the reason and nothing moved. "Show me a failed check" sends the answers
 * as they stand, so the real automatic check refuses them.
 */
export function TaskPanel({ config, practised = [], onSettled }: { config: PublicConfig; practised?: readonly string[]; onSettled?: (t: TaskView) => void }) {
  const { t, lang } = useT();
  const [phase, setPhase] = useState<Phase>("idle");
  const [task, setTask] = useState<TaskView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [at, setAt] = useState(0);
  const [values, setValues] = useState<ItemAnswer[]>([]);
  // A requester's batch link (/work?batch=…&kind=…) picks the kind and names the batch in each task request.
  const [link] = useState(() => rememberBatchLink(window.location.search));
  const [kind, setKind] = useState<Kind>(link?.kind ?? "T2");
  const [left, setLeft] = useState(config.had_masa_tugasan_s);
  /** Kinds whose practice this worker passed in this visit; with `practised` from the server they need no practice. */
  const [passedHere, setPassedHere] = useState<Kind[]>([]);
  const needsPractice = !practised.includes(kind) && !passedHere.includes(kind);
  const startedAt = useRef(0);
  const itemShown = useRef(0);
  const times = useRef<number[]>([]);
  const abort = useRef(new AbortController());
  const card = useRef<HTMLElement>(null);
  useStepTop(card, `${phase} ${at}`);
  const cfg = taskConfig(config);
  const amount = task ? formatCkb(task.amount / 1e8, lang) : formatCkb(config.bayaran_tugasan_ckb, lang);

  const show = (v: TaskView) => {
    setTask(v);
    setPhase(v.status === "passed" && v.paidAt !== null ? "paid" : "failed");
    onSettled?.(v);
  };
  const fail = (e: unknown) => {
    if (abort.current.signal.aborted) return;
    setError(codeOf(e));
    setPhase("error");
  };

  const leave = async () => {
    if (!task) return;
    setPhase("checking");
    try {
      show(await leaveTask(await loadWorkerNode(), cfg, task, abort.current.signal));
    } catch (e) {
      fail(e);
    }
  };

  // Finish anything a previous visit left open (a lock, a pass not yet settled).
  useEffect(() => {
    const ctl = abort.current;
    void loadWorkerNode()
      .then((node) => resumeTask(node, taskConfig(config), ctl.signal))
      .then((v) => v && show(v))
      .catch(fail);
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per mount
  }, []);

  // Leaving the page mid-task cancels the lock (PRD 5.3 "tinggal").
  useEffect(() => {
    if (phase !== "answering" || !task) return;
    const onHide = () => void loadWorkerNode().then((node) => leaveOnHide(node, task));
    window.addEventListener("pagehide", onHide);
    const tick = window.setInterval(() => {
      const remain = config.had_masa_tugasan_s - Math.floor((Date.now() - startedAt.current) / 1000);
      setLeft(Math.max(0, remain));
      if (remain <= 0) void leave();
    }, 1000);
    return () => {
      window.removeEventListener("pagehide", onHide);
      window.clearInterval(tick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-arm per task
  }, [phase, task]);

  /** `failAtOnce`: lock a new task and send no answers, so the real check refuses it (the paid screen's shortcut). */
  const start = async (want: Kind = kind, failAtOnce = false) => {
    setError(null);
    setPhase("locking");
    try {
      const node = await loadWorkerNode();
      const v = await beginTask(node, cfg, abort.current.signal, want, link?.batch);
      setTask(v);
      if (failAtOnce) {
        setPhase("checking");
        show(await submitTask(node, cfg, v, [], abort.current.signal));
        return;
      }
      setValues(v.items.map(() => emptyAnswer(v.kind)));
      setAt(0);
      times.current = v.items.map(() => 0);
      startedAt.current = itemShown.current = Date.now();
      setLeft(config.had_masa_tugasan_s);
      setPhase("answering");
    } catch (e) {
      // First task of a kind: its unpaid practice comes first (PRD 7).
      if (e instanceof ApiError && e.code === "practice_required" && typeof e.data.kind === "string") {
        setKind(e.data.kind as Kind);
        setPhase("practice");
        return;
      }
      fail(e);
    }
  };

  const send = useCallback(
    async (upTo: number) => {
      if (!task) return;
      times.current[at] = (times.current[at] ?? 0) + Date.now() - itemShown.current;
      const answers = task.items.slice(0, upTo).map((it, i) => ({ itemId: it.id, value: values[i] ?? emptyAnswer(task.kind), ms: times.current[i] ?? 0 }));
      setPhase("checking");
      try {
        show(await submitTask(await loadWorkerNode(), cfg, task, answers, abort.current.signal));
      } catch (e) {
        fail(e);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- cfg is derived from config
    [task, at, values, config],
  );

  const next = () => {
    times.current[at] = (times.current[at] ?? 0) + Date.now() - itemShown.current;
    itemShown.current = Date.now();
    setAt(at + 1);
  };
  const change = (v: ItemAnswer) => setValues((all) => all.map((x, k) => (k === at ? v : x)));
  const value = values[at] ?? null;
  const canGo = task ? answered(task.kind, value) : false;

  /** Which kind the next task is; shown wherever a new task can start, with a warning when its practice comes first. */
  const chooser = (
    <>
      <div className="job-kinds" role="radiogroup" aria-label={t("task.kindLabel")}>
        {KINDS.map((k) => (
          <button key={k} type="button" role="radio" className="job-kind" aria-checked={kind === k} onClick={() => setKind(k)}>
            {t(`task.kinds.${k}`)}
          </button>
        ))}
      </div>
      {link && <p className="quiet small">{t("task.fromBatch")}</p>}
      {needsPractice && (
        <p className="job-practice-note small" data-testid="practice-note">
          {t("task.practiceFirst", { kind: t(`task.kinds.${kind}`), need: config.kuiz.ambang_lulus })}
        </p>
      )}
    </>
  );

  const total = task?.items.length ?? config.pertimbangan_setiap_tugasan;
  const filled = phase === "paid" ? total : phase === "answering" ? at : 0;
  const ms = task ? payMs(task) : null;
  const item = task?.items[at];

  return (
    <section ref={card} className="job" aria-labelledby="job-title" data-phase={phase}>
      <h2 id="job-title" className="visually-hidden">
        {t("task.title")}
      </h2>
      <div className="job-head">
        <p className="job-state" role="status">
          {t(`task.state.${phase}`, { amount })}
        </p>
        {task && phase !== "idle" && phase !== "locking" && phase !== "practice" && (
          <p className="job-hash mono small" title={task.paymentHash}>
            <span className="quiet">{t("task.hash")} </span>
            {shortHash(task.paymentHash, 8)}
          </p>
        )}
      </div>

      {phase !== "practice" && (
        <ol className="job-cells" aria-label={t("task.progress", { done: filled, total })}>
          {Array.from({ length: total }, (_, i) => (
            <li key={i} className="job-cell" data-on={i < filled} />
          ))}
        </ol>
      )}

      {phase === "idle" && (
        <div className="job-body">
          <p>{t("task.intro", { amount, total, min: config.had_masa_tugasan_s / 60 })}</p>
          {chooser}
          <button type="button" className="btn btn-primary" onClick={() => void start()}>
            {t("task.start")}
          </button>
        </div>
      )}

      {phase === "practice" && (
        <PracticePanel kind={kind} need={config.kuiz.ambang_lulus} onPassed={() => {
            setPassedHere((all) => [...all, kind]);
            void start(kind);
          }} onClose={() => setPhase("idle")} />
      )}

      {phase === "answering" && item && task && (
        <div className="job-body">
          <div className="job-meta small">
            <span>{t("task.count", { n: at + 1, total })}</span>
            <span className="mono quiet">{t("task.left", { m: Math.floor(left / 60), s: String(left % 60).padStart(2, "0") })}</span>
          </div>
          {left <= config.amaran_masa_tugasan_s && (
            <p className="job-warn small" role="alert">
              {t("task.timeWarn", { n: config.amaran_masa_tugasan_s })}
            </p>
          )}
          <TaskItemView kind={task.kind} content={item.content} value={value} onChange={change} />
          <div className="job-actions">
            {at < total - 1 ? (
              <button type="button" className="btn btn-primary" disabled={!canGo} onClick={next}>
                {t("task.next")}
              </button>
            ) : (
              <button type="button" className="btn btn-primary" disabled={!canGo} onClick={() => void send(total)}>
                {t("task.send")}
              </button>
            )}
            <button type="button" className="btn btn-secondary" onClick={() => void send(at)}>
              {t("task.showFail")}
            </button>
            <button type="button" className="job-leave" onClick={() => void leave()}>
              {t("task.leave")}
            </button>
          </div>
        </div>
      )}

      {phase === "paid" && task && (
        <div className="job-body">
          <p className="job-stamp" data-kind="paid">
            {t("task.paid")}
          </p>
          <p>{ms === null ? t("task.paidBody", { amount }) : t("task.paidMs", { amount, ms })}</p>
          {chooser}
          {/* The stamp is this state's accent; the next steps stay outlined. A tester asked for the failed check here. */}
          <div className="job-actions">
            <button type="button" className="btn btn-secondary" onClick={() => void start()}>
              {t("task.again")}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => void start(kind, true)}>
              {t("task.showFail")}
            </button>
          </div>
        </div>
      )}

      {phase === "failed" && task && (
        <div className="job-body">
          <p className="job-stamp" data-kind="failed">
            {t("task.nothing")}
          </p>
          <p>{t("task.failedBody", { amount })}</p>
          <p className="job-reason">
            <span className="quiet">{t("task.reason")} </span>
            {t(`task.reasons.${REASONS.includes(task.reason ?? "") ? task.reason : "unknown"}`)}
          </p>
          {task.reason === "gold_wrong" && (
            <p className="quiet small" data-testid="gold-hint">
              {t("task.goldHidden")} {t(`task.goldTip.${task.kind}`)}
            </p>
          )}
          {chooser}
          <button type="button" className="btn btn-primary" onClick={() => void start()}>
            {t("task.again")}
          </button>
        </div>
      )}

      {phase === "error" && (
        <div className="job-body" role="alert">
          <p>{t(`task.errors.${taskErrorKey(error ?? "unknown")}`)}</p>
          <button type="button" className="btn btn-secondary" onClick={() => void start()}>
            {t("task.retry")}
          </button>
        </div>
      )}
    </section>
  );
}
