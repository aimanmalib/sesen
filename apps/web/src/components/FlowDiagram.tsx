import { useT } from "../lib/i18n";

/**
 * One task between the two Fiber nodes (PRD 5.3), drawn as a sequence: two lifelines and the messages between them.
 * Plain HTML so the labels reflow and stay readable at 320 px; the arrows are CSS rules with drawn heads.
 */
const MESSAGES = [
  { id: "invoice", dir: "left" },
  { id: "lock", dir: "right" },
  { id: "work", dir: "self" },
  { id: "pass", dir: "right" },
  { id: "settle", dir: "left" },
  { id: "fail", dir: "right", alt: true },
] as const;

export function FlowDiagram() {
  const { t } = useT();
  return (
    <figure className="flow" aria-label={t("how.diagram.label")}>
      <div className="flow-heads" aria-hidden="true">
        <span className="flow-head">{t("how.diagram.platform")}</span>
        <span className="flow-head">{t("how.diagram.worker")}</span>
      </div>
      <ol className="flow-msgs">
        {MESSAGES.map((m) => (
          <li key={m.id} className="flow-msg" data-dir={m.dir} data-alt={"alt" in m || undefined}>
            <span className="flow-label">{t(`how.diagram.${m.id}`)}</span>
            {m.dir !== "self" && <span className="flow-arrow" aria-hidden="true" />}
          </li>
        ))}
      </ol>
    </figure>
  );
}
