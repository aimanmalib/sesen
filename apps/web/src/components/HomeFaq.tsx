import measured from "../content/measured.json";
import en from "../locales/en.json";
import { useT } from "../lib/i18n";

// The questions are the keys of faq.items: adding one is a text change in both language files, not a code change.
const QUESTIONS = Object.keys(en.faq.items);

/** What workers and data teams ask before starting; native disclosure, so it works without script and with a keyboard. */
export function HomeFaq() {
  const { t, lang } = useT();
  const ms = new Intl.NumberFormat(lang === "ms" ? "ms-MY" : "en-GB", { useGrouping: false }).format(measured.settleMedianMs.value);
  return (
    <section id="faq" className="wrap section faq" aria-labelledby="faq-title">
      <h2 id="faq-title">{t("faq.title")}</h2>
      <div className="faq-list">
        {QUESTIONS.map((q) => (
          <details key={q} className="faq-item">
            <summary>{t(`faq.items.${q}.q`)}</summary>
            <p>{t(`faq.items.${q}.a`, { ms })}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
