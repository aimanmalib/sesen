import { useT } from "../lib/i18n";
import type { TaskItem } from "../lib/task";

/** One T2 judgment: the sentence as a row of words; the worker taps every English word (PRD 7). */
export function TaskItemView({ item, picked, onToggle }: { item: TaskItem; picked: ReadonlySet<number>; onToggle: (i: number) => void }) {
  const { t } = useT();
  return (
    <fieldset className="job-item">
      <legend className="job-ask">
        {t("task.ask")}
        <span className="quiet small" lang="en">
          {" "}
          {t("task.askGloss")}
        </span>
      </legend>
      <div className="job-words" lang="ms">
        {item.content.tokens.map((w, i) => (
          <button key={i} type="button" className="job-word" aria-pressed={picked.has(i)} onClick={() => onToggle(i)}>
            {w}
          </button>
        ))}
      </div>
      <p className="quiet small">{t("task.noneHint")}</p>
    </fieldset>
  );
}
