import { useEffect, useState } from "react";
import { useT } from "../lib/i18n";
import { rq, type ItemResult, type Kind } from "../lib/requester";

const pct = (v: number | null, lang: string) =>
  v === null ? "–" : new Intl.NumberFormat(lang === "ms" ? "ms-MY" : "en-GB", { style: "percent", maximumFractionDigits: 0 }).format(v);

/** The item as one line of text: the English sentence (T1), the sentence (T2) or the message (T3). */
function itemText(content: unknown): string {
  const c = content as { en?: string; tokens?: string[]; teks?: string };
  return c.en ?? c.tokens?.join(" ") ?? c.teks ?? "";
}

/** One answer in words: the translation picked (T1), the English words tapped (T2), the intent (T3). */
function useAnswerText(kind: Kind, content: unknown) {
  const { t } = useT();
  return (v: unknown): string => {
    if (kind === "T1") return v === "same" ? t("task.t1.same") : typeof v === "string" ? v.toUpperCase() : "–";
    if (kind === "T3") return typeof v === "string" ? t(`task.t3.intents.${v}`) : "–";
    const tokens = (content as { tokens?: string[] }).tokens ?? [];
    const words = Array.isArray(v) ? v.map((i) => tokens[Number(i)]).filter(Boolean) : [];
    return words.length ? words.join(", ") : t("request.results.noEnglish");
  };
}

function Row({ r, kind }: { r: ItemResult; kind: Kind }) {
  const { t, lang } = useT();
  const say = useAnswerText(kind, r.content);
  return (
    <tr>
      <th scope="row" lang="ms">
        {itemText(r.content)}
      </th>
      <td data-label={t("request.results.votes")}>
        {r.votes.length === 0 ? (
          <span className="quiet">{t("request.results.noVotes")}</span>
        ) : (
          <ul className="req-votes">
            {r.votes.map((v, i) => (
              <li key={i} data-scripted={v.scripted}>
                <span className="mono req-voter">{t("request.results.worker", { n: v.worker })}</span> {say(v.value)}
                {v.scripted && <span className="req-tag">{t("request.results.scripted")}</span>}
              </li>
            ))}
          </ul>
        )}
      </td>
      <td data-label={t("request.results.majority")}>{r.majority === null ? "–" : say(r.majority)}</td>
      <td data-label={t("request.results.agreement")}>
        <span className="mono">{pct(r.agreement, lang)}</span>
      </td>
    </tr>
  );
}

/**
 * The answers on screen (JR2b): each item with every vote, the majority label and agreement, as the export has them.
 * Votes from the scripted live check are listed and marked; they are not in the downloaded file and not in the majority.
 * `version` (the batch's done count) refetches when more answers arrive.
 */
export function BatchResults({ batchId, kind, version }: { batchId: number; kind: Kind; version: number }) {
  const { t } = useT();
  const [items, setItems] = useState<ItemResult[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    rq<{ items: ItemResult[] }>("GET", `/api/requester/batches/${batchId}/results`)
      .then((r) => {
        if (!live) return;
        setItems(r.items);
        setFailed(false);
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [batchId, version]);

  if (failed) return <p className="form-error">{t("request.errors.failed")}</p>;
  if (!items) return <p className="quiet small" aria-busy="true">{t("request.results.loading")}</p>;
  const answered = items.filter((r) => r.votes.length > 0).length;
  return (
    <div className="req-results">
      <p className="small">{t("request.results.summary", { answered, total: items.length })}</p>
      <table className="req-table">
        <thead>
          <tr>
            <th scope="col">{t("request.results.item")}</th>
            <th scope="col">{t("request.results.votes")}</th>
            <th scope="col">{t("request.results.majority")}</th>
            <th scope="col">{t("request.results.agreement")}</th>
          </tr>
        </thead>
        <tbody>
          {items.map((r) => (
            <Row key={r.itemId} r={r} kind={kind} />
          ))}
        </tbody>
      </table>
      <p className="quiet small">{t("request.results.note")}</p>
    </div>
  );
}
