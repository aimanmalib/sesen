import { EmptyState } from "./EmptyState";
import { useRef, useState } from "react";
import { ApiError } from "../lib/api";
import { formatCkb } from "../lib/config";
import { useT } from "../lib/i18n";
import { useStepTop } from "../lib/step-top";
import { batchLink, downloadExport, rq, toCkb, type Board } from "../lib/requester";
import { BatchResults } from "./BatchResults";

/** Most cells a progress row draws; a larger batch fills them in proportion. */
const CELLS_MAX = 40;

const pct = (v: number | null, lang: string) =>
  v === null ? "–" : new Intl.NumberFormat(lang === "ms" ? "ms-MY" : "en-GB", { style: "percent", maximumFractionDigits: 0 }).format(v);

/** Judgments as a row of sen cells, the product's motif: filled for each judgment done in a passed task. */
function Cells({ done, wanted }: { done: number; wanted: number }) {
  const n = Math.max(1, Math.min(wanted, CELLS_MAX));
  const filled = wanted ? Math.round((Math.min(done, wanted) / wanted) * n) : 0;
  return (
    <div className="req-cells" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className="req-cell" data-on={i < filled} />
      ))}
    </div>
  );
}

function Row({ b, balance, feePercent, onChanged }: { b: Board; balance: number; feePercent: number; onChanged: () => void }) {
  const { t, lang } = useT();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);
  const link = batchLink(window.location.origin, b);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  const act = async (action: "launch" | "pause" | "end") => {
    setBusy(true);
    setError(null);
    try {
      await rq("POST", `/api/requester/batches/${b.id}/status`, { action });
      onChanged();
    } catch (e) {
      setError(e instanceof ApiError && e.code === "insufficient_funds" ? "insufficientFunds" : "failed");
    } finally {
      setBusy(false);
    }
  };
  const save = (format: "jsonl" | "csv") => downloadExport(b.id, format).catch(() => setError("failed"));
  const perTask = b.pay + Math.round((b.pay * feePercent) / 100);
  const ckb = (s: number) => formatCkb(toCkb(s), lang);

  return (
    <li className="req-batch" data-status={b.status}>
      <div className="req-batch-head">
        <h3>{b.name}</h3>
        <span className="req-status">{t(`request.status.${b.status}`)}</span>
      </div>
      <p className="quiet small">
        {t("request.batchMeta", { kind: t(`task.kinds.${b.kind}`), pay: ckb(b.pay), workers: t(b.redundancy === 1 ? "request.workerOne" : "request.workerMany", { n: b.redundancy }) })}
      </p>
      <Cells done={b.done} wanted={b.wanted} />
      <dl className="req-figures">
        <div>
          <dt>{t("request.fig.done")}</dt>
          <dd className="mono">{t("request.fig.doneValue", { done: b.done, wanted: b.wanted })}</dd>
        </div>
        <div>
          <dt>{t("request.fig.passRate")}</dt>
          <dd className="mono">{pct(b.passRate, lang)}</dd>
        </div>
        <div>
          <dt>{t("request.fig.agreement")}</dt>
          <dd className="mono">{pct(b.agreement, lang)}</dd>
        </div>
        <div>
          <dt>{t("request.fig.spent")}</dt>
          <dd className="mono">{ckb(b.spent)}</dd>
        </div>
        <div>
          <dt>{t("request.fig.locked")}</dt>
          <dd className="mono">{ckb(b.locked)}</dd>
        </div>
      </dl>
      {b.status !== "ended" && b.status !== "running" && balance < perTask && <p className="quiet small">{t("request.needFunds", { amount: ckb(perTask) })}</p>}
      <div className="wallet-actions">
        {(b.status === "draft" || b.status === "paused") && (
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void act("launch")}>
            {t("request.launch")}
          </button>
        )}
        {b.status === "running" && (
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void act("pause")}>
            {t("request.pause")}
          </button>
        )}
        <button type="button" className="btn btn-secondary" onClick={() => void save("jsonl")}>
          {t("request.exportJsonl")}
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => void save("csv")}>
          {t("request.exportCsv")}
        </button>
        {b.status !== "ended" && (
          <button type="button" className="text-btn" disabled={busy} onClick={() => void act("end")}>
            {t("request.end")}
          </button>
        )}
      </div>
      {error && (
        <p className="form-error" role="alert">
          {t(`request.errors.${error}`)}
        </p>
      )}
      {b.status !== "ended" && (
        <div className="req-share">
          <h4 className="req-label">{t("request.share.title")}</h4>
          <p className="quiet small">{t("request.share.hint")}</p>
          <p className="mono small req-link-text">{link}</p>
          <button type="button" className="btn btn-secondary" onClick={() => void copy()}>
            {copied ? t("request.share.copied") : t("request.share.copy")}
          </button>
        </div>
      )}
      <button type="button" className="text-btn" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {open ? t("request.results.hide") : t("request.results.show")}
      </button>
      {open && <BatchResults batchId={b.id} kind={b.kind} version={b.done} />}
    </li>
  );
}

/** The requester's batches, newest first: status, judgments as cells, the five figures, controls and export. */
export function BatchBoard({ batches, balance, feePercent, onChanged }: { batches: Board[]; balance: number; feePercent: number; onChanged: () => void }) {
  const { t } = useT();
  // The form sits under the board: a new batch lands above it, off the screen on a phone.
  const board = useRef<HTMLElement>(null);
  useStepTop(board, String(batches.length));
  return (
    <section ref={board} className="req-board" aria-labelledby="req-board-title">
      <h2 id="req-board-title">{t("request.batches")}</h2>
      {batches.length === 0 ? (
        <EmptyState>
          <p>{t("request.noBatches")}</p>
        </EmptyState>
      ) : (
        <ol className="req-batches">
          {batches.map((b) => (
            <Row key={b.id} b={b} balance={balance} feePercent={feePercent} onChanged={onChanged} />
          ))}
        </ol>
      )}
    </section>
  );
}
