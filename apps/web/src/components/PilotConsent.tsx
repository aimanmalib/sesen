import { useT } from "../lib/i18n";

const POINTS = ["voluntary", "noValue", "dataset", "quotes"] as const;

/**
 * The pilot consent screen (PRD 8.1): shown inside the start form when the link carries a pilot code or the server
 * says the code is a pilot code. The checkbox is required, so setup cannot start without it.
 */
export function PilotConsent() {
  const { t } = useT();
  return (
    <fieldset className="consent" aria-labelledby="consent-title">
      <h2 id="consent-title" className="consent-title">
        {t("consent.title")}
      </h2>
      <p className="quiet">{t("consent.lead")}</p>
      <ul className="consent-points">
        {POINTS.map((p) => (
          <li key={p}>{t(`consent.points.${p}`)}</li>
        ))}
      </ul>
      <label className="consent-agree">
        <input type="checkbox" name="consent" required />
        <span>{t("consent.agree")}</span>
      </label>
    </fieldset>
  );
}
