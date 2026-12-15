import measured from "../content/measured.json";
import { useT } from "../lib/i18n";

/** The hero's measured row: three figures from docs/TEST-RESULTS.md (content/measured.json), with where they came from. */
export function HomeFacts() {
  const { t, lang } = useT();
  const num = (n: number) => new Intl.NumberFormat(lang === "ms" ? "ms-MY" : "en-GB").format(n);
  // Milliseconds and seconds are written as the documents write them («1003 ms»), without a thousands separator.
  const plain = (n: number) => new Intl.NumberFormat(lang === "ms" ? "ms-MY" : "en-GB", { useGrouping: false }).format(n);
  const facts = [
    { id: "paid", value: `${num(measured.paid.value)} / ${num(measured.passed.value)}`, label: t("facts.paidLabel") },
    { id: "settle", value: `${plain(measured.settleMedianMs.value)} ms`, label: t("facts.settleLabel") },
    { id: "first", value: `${plain(measured.firstPaidMedianS.value)} s`, label: t("facts.firstLabel") },
  ];
  return (
    <div className="facts-wrap">
      <dl className="facts" aria-label={t("facts.label")}>
        {facts.map((f) => (
          <div key={f.id} className="fact">
            <dt>{f.label}</dt>
            <dd className="fact-value">{f.value}</dd>
          </div>
        ))}
      </dl>
      <p className="small quiet">{t("facts.note", { paid: num(measured.paid.value), runs: num(measured.firstPaidRuns.value) })}</p>
      <a href={measured.howMeasured} className="hero-data facts-how">
        {t("facts.how")}
      </a>
    </div>
  );
}
