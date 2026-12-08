import { useT } from "../lib/i18n";
import type { ItemAnswer, ItemContent, Kind } from "../lib/task";

interface Props {
  kind: Kind;
  content: ItemContent;
  value: ItemAnswer;
  onChange: (v: ItemAnswer) => void;
}

/** The ask in Malay with its English gloss, as every task kind shows it (PRD 7). */
function Ask({ ms, en }: { ms: string; en: string }) {
  return (
    <legend className="job-ask">
      <span lang="ms">{ms}</span>
      <span className="quiet small" lang="en">
        {" "}
        {en}
      </span>
    </legend>
  );
}

/** T2: the sentence as a row of words; the worker taps every English word. */
function Words({ content, value, onChange }: { content: { tokens: string[] }; value: ItemAnswer; onChange: (v: ItemAnswer) => void }) {
  const { t } = useT();
  const picked = new Set(Array.isArray(value) ? value : []);
  const toggle = (i: number) => onChange([...(picked.has(i) ? [...picked].filter((x) => x !== i) : [...picked, i])].sort((a, b) => a - b));
  return (
    <>
      <Ask ms={t("task.ask")} en={t("task.askGloss")} />
      <div className="job-words" lang="ms">
        {content.tokens.map((w, i) => (
          <button key={i} type="button" className="job-word" aria-pressed={picked.has(i)} onClick={() => toggle(i)}>
            {w}
          </button>
        ))}
      </div>
      <p className="quiet small">{t("task.noneHint")}</p>
    </>
  );
}

/** T1: an English sentence and two Malay translations; the worker picks the more natural one, or both. */
function Pair({ content, value, onChange }: { content: { en: string; a: string; b: string }; value: ItemAnswer; onChange: (v: ItemAnswer) => void }) {
  const { t } = useT();
  return (
    <>
      <Ask ms={t("task.t1.ask")} en={t("task.t1.askGloss")} />
      <p className="job-source" lang="en">
        {content.en}
      </p>
      <div className="job-choices">
        {(["a", "b"] as const).map((k) => (
          <button key={k} type="button" className="job-choice" aria-pressed={value === k} onClick={() => onChange(k)}>
            <span className="job-choice-key mono" aria-hidden="true">
              {k.toUpperCase()}
            </span>
            <span lang="ms">{content[k]}</span>
          </button>
        ))}
        <button type="button" className="job-choice job-choice-same" aria-pressed={value === "same"} onClick={() => onChange("same")}>
          {t("task.t1.same")}
        </button>
      </div>
    </>
  );
}

/** T3: a short customer message; the worker picks one intent. */
function Intent({ content, value, onChange }: { content: { teks: string; niat: string[] }; value: ItemAnswer; onChange: (v: ItemAnswer) => void }) {
  const { t } = useT();
  return (
    <>
      <Ask ms={t("task.t3.ask")} en={t("task.t3.askGloss")} />
      <p className="job-message" lang="ms">
        {content.teks}
      </p>
      <div className="job-intents">
        {content.niat.map((n) => (
          <button key={n} type="button" className="job-word" aria-pressed={value === n} onClick={() => onChange(n)}>
            {t(`task.t3.intents.${n}`)}
          </button>
        ))}
      </div>
    </>
  );
}

/** One judgment of any kind; the shape of `content` follows the task's kind. */
export function TaskItemView({ kind, content, value, onChange }: Props) {
  return (
    <fieldset className="job-item" data-kind={kind}>
      {kind === "T1" && "en" in content && <Pair content={content} value={value} onChange={onChange} />}
      {kind === "T2" && "tokens" in content && <Words content={content} value={value} onChange={onChange} />}
      {kind === "T3" && "niat" in content && <Intent content={content} value={value} onChange={onChange} />}
    </fieldset>
  );
}
