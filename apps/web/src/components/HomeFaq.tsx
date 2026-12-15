import measured from "../content/measured.json";
import { useT } from "../lib/i18n";

const QUESTIONS = ["crypto", "when", "fail", "keys", "cash"] as const;

/** Five questions a worker asks before starting; native disclosure, so it works without script and with a keyboard. */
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
