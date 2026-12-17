import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { ApiError } from "../lib/api";
import { formatCkb } from "../lib/config";
import { useT } from "../lib/i18n";
import { defaultTemplateId, templatesDefaultFirst } from "../lib/default-template";
import { rq, toCkb, type BatchDraft, type Preview, type Workspace } from "../lib/requester";

/** Wait after the last keystroke before asking the server for a cost preview. */
const PREVIEW_DELAY_MS = 400;

/**
 * New batch (PRD 3.2): a template (task kind), the requester's own items pasted as lines or read from a CSV file, pay
 * per task and redundancy, and the cost preview the server works out from config. The batch starts as a draft.
 * `practised` = task kinds this browser's worker passed the practice quiz for; one of them opens first.
 */
export function BatchForm({ ws, practised, onCreated }: { ws: Workspace; practised: readonly string[]; onCreated: () => void }) {
  const { t, lang } = useT();
  const L = ws.limits;
  const [firstId] = useState(() => defaultTemplateId(ws.templates, practised, ws.defaultKind));
  const [template, setTemplate] = useState(firstId);
  const listed = templatesDefaultFirst(ws.templates, firstId);
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [payCkb, setPayCkb] = useState(L.payDefaultCkb);
  const [redundancy, setRedundancy] = useState(L.redundancyDefault);
  const [lastPreview, setPreview] = useState<Preview | null>(null);
  const [lastProblems, setProblems] = useState<Preview["problems"]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const tpl = ws.templates.find((x) => x.id === template);
  const draft: BatchDraft = { name, template, format: file ? "csv" : "lines", text: file ? file.text : text, payCkb, redundancy };
  const key = JSON.stringify(draft);

  useEffect(() => {
    const body = JSON.parse(key) as BatchDraft;
    if (body.text.trim() === "") return;
    let live = true;
    const id = window.setTimeout(() => {
      rq<Preview>("POST", "/api/requester/preview", body)
        .then((p) => {
          if (!live) return;
          setPreview(p);
          setProblems(p.problems);
          setError(null);
        })
        .catch((e: unknown) => {
          if (!live) return;
          setPreview(null);
          setError(e instanceof ApiError ? e.code : "failed");
        });
    }, PREVIEW_DELAY_MS);
    return () => {
      live = false;
      window.clearTimeout(id);
    };
  }, [key]);

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.currentTarget.files?.[0];
    e.currentTarget.value = "";
    if (f) setFile({ name: f.name, text: await f.text() });
  };

  /** The template's own sentences, one worker each: a batch two tasks can finish, to see the whole loop. */
  const loadSamples = () => {
    if (!tpl) return;
    setFile(null);
    setText(tpl.samples.join("\n"));
    setRedundancy(L.sampleRedundancy);
    if (name.trim() === "") setName(t("request.form.sampleName", { kind: t(`task.kinds.${tpl.kind}`) }).slice(0, 60));
  };

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    try {
      await rq("POST", "/api/requester/batches", draft);
      setText("");
      setFile(null);
      setName("");
      setPreview(null);
      onCreated();
    } catch (err) {
      if (err instanceof ApiError && Array.isArray(err.data.problems)) setProblems(err.data.problems as Preview["problems"]);
      setError(err instanceof ApiError ? err.code : "failed");
    } finally {
      setBusy(false);
    }
  };

  const ckb = (s: number) => formatCkb(toCkb(s), lang);
  // Nothing to price once the items are cleared; the last answer is kept but not shown.
  const empty = draft.text.trim() === "";
  const preview = empty ? null : lastPreview;
  const problems = empty ? [] : lastProblems;
  const ready = !!preview && preview.items > 0 && preview.problemCount === 0 && name.trim() !== "";

  return (
    <form className="req-form" onSubmit={(e) => void submit(e)} aria-labelledby="req-form-title">
      <h2 id="req-form-title">{t("request.form.title")}</h2>
      <label className="work-field">
        <span className="work-field-label">{t("request.form.name")}</span>
        <input value={name} onChange={(e) => setName(e.currentTarget.value)} required maxLength={60} autoComplete="off" />
      </label>

      <fieldset className="req-fieldset">
        <legend className="work-field-label">{t("request.form.template")}</legend>
        <div className="job-kinds" role="radiogroup" aria-label={t("request.form.template")}>
          {listed.map((x) => (
            <button key={x.id} type="button" role="radio" className="job-kind" aria-checked={template === x.id} onClick={() => setTemplate(x.id)}>
              {t(`task.kinds.${x.kind}`)}
            </button>
          ))}
        </div>
        {tpl && <p className="quiet small">{t(`request.form.what.${tpl.kind}`, { gold: tpl.gold })}</p>}
      </fieldset>

      <label className="work-field">
        <span className="work-field-label">{t("request.form.items")}</span>
        <textarea
          className="req-text"
          value={file ? "" : text}
          disabled={!!file}
          onChange={(e) => setText(e.currentTarget.value)}
          rows={7}
          spellCheck={false}
          placeholder={tpl ? t(`request.form.placeholder.${tpl.kind}`) : ""}
        />
        <span className="quiet small">{tpl && t(`request.form.linesHint.${tpl.kind}`, { max: L.itemsMax, chars: L.charsMax })}</span>
      </label>
      <div className="req-file">
        {tpl && tpl.samples.length > 0 && (
          <button type="button" className="btn btn-secondary" onClick={loadSamples}>
            {t("request.form.samples", { n: tpl.samples.length })}
          </button>
        )}
        {file ? (
          <>
            <span className="small">{t("request.form.fromFile", { name: file.name })}</span>
            <button type="button" className="text-btn" onClick={() => setFile(null)}>
              {t("request.form.clearFile")}
            </button>
          </>
        ) : (
          <label className="btn btn-secondary req-file-pick">
            {t("request.form.csv")}
            <input type="file" accept=".csv,text/csv" className="visually-hidden" onChange={(e) => void pick(e)} />
          </label>
        )}
        {tpl && <span className="quiet small">{t("request.form.csvHint", { columns: tpl.columns.join(", ") })}</span>}
      </div>

      <div className="req-terms">
        <label className="work-field">
          <span className="work-field-label">{t("request.form.pay")}</span>
          <input type="number" inputMode="decimal" min={L.payMinCkb} max={L.payMaxCkb} step="any" value={payCkb} onChange={(e) => setPayCkb(Number(e.currentTarget.value))} />
        </label>
        <label className="work-field">
          <span className="work-field-label">{t("request.form.redundancy")}</span>
          <input type="number" inputMode="numeric" min={1} max={L.redundancyMax} step={1} value={redundancy} onChange={(e) => setRedundancy(Number(e.currentTarget.value))} />
        </label>
      </div>
      <p className="quiet small">{t("request.form.termsHint", { min: L.payMinCkb, max: L.payMaxCkb, size: L.taskSize, fee: L.feePercent })}</p>

      {preview && preview.items > 0 && (
        <div className="req-preview" aria-live="polite">
          <p className="req-preview-total">{ckb(preview.total)}</p>
          <p className="small">
            {t("request.form.previewLine", {
              items: preview.items,
              workers: t(preview.redundancy === 1 ? "request.workerOne" : "request.workerMany", { n: preview.redundancy }),
              tasks: preview.tasks,
              pay: ckb(preview.pay),
              fee: ckb(preview.fee),
            })}
          </p>
        </div>
      )}
      {problems.length > 0 && (
        <ul className="req-problems" role="alert">
          {problems.map((p) => (
            <li key={`${p.line}-${p.problem}`}>{t(`request.form.problems.${p.problem}`, { line: p.line })}</li>
          ))}
        </ul>
      )}
      {error && error !== "rows_invalid" && (
        <p className="form-error" role="alert">
          {t(`request.form.errors.${["bad_pay", "bad_redundancy", "bad_name", "no_items"].includes(error) ? error : "failed"}`)}
        </p>
      )}
      <button type="submit" className="btn btn-primary" disabled={!ready || busy}>
        {t("request.form.create")}
      </button>
    </form>
  );
}
