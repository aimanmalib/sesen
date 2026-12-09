import { useEffect, useState, type FormEvent } from "react";
import { api } from "../lib/api";
import type { PublicConfig } from "../lib/config";
import { useT } from "../lib/i18n";

interface PilotStatus {
  member: boolean;
  survey: "none" | "waiting" | "due" | "done";
}

/**
 * The pilot's five questions (PRD 8.1), asked once after the configured number of paid tasks. Question ids and the
 * scale come from config (pilot.*); their words from the language files (survey.q.<id>). Hidden outside the pilot.
 */
export function SurveyPanel({ config, refresh }: { config: PublicConfig; refresh: number }) {
  const { t } = useT();
  const [status, setStatus] = useState<PilotStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const p = config.pilot;

  useEffect(() => {
    let live = true;
    api<PilotStatus>("GET", "/api/workers/me/pilot").then(
      (s) => live && setStatus(s),
      () => live && setStatus(null),
    );
    return () => {
      live = false;
    };
  }, [refresh]);

  if (!status?.member || status.survey === "none" || status.survey === "waiting") return null;
  if (status.survey === "done") {
    return (
      <p className="survey-done" role="status">
        {t("survey.done")}
      </p>
    );
  }

  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const scale = Object.fromEntries(p.soalan_skala.map((id) => [id, Number(f.get(id))]));
    const open = Object.fromEntries(p.soalan_terbuka.map((id) => [id, String(f.get(id) ?? "")]));
    setBusy(true);
    setError(null);
    try {
      setStatus(await api<PilotStatus>("POST", "/api/workers/me/survey", { scale, open }));
    } catch {
      setError("survey.error");
    } finally {
      setBusy(false);
    }
  };

  const values = Array.from({ length: p.skala_maks }, (_, i) => i + 1);
  return (
    <section className="survey" aria-labelledby="survey-title">
      <h2 id="survey-title">{t("survey.title")}</h2>
      <p className="quiet">{t("survey.lead")}</p>
      <form className="survey-form" onSubmit={(e) => void send(e)}>
        {p.soalan_skala.map((id) => (
          <fieldset key={id} className="survey-q">
            <legend>{t(`survey.q.${id}`)}</legend>
            <div className="scale">
              {values.map((v) => (
                <label key={v} className="scale-cell">
                  <input type="radio" name={id} value={v} required />
                  <span>{v}</span>
                </label>
              ))}
            </div>
            <div className="scale-ends quiet small">
              <span>{t("survey.low")}</span>
              <span>{t("survey.high")}</span>
            </div>
          </fieldset>
        ))}
        {p.soalan_terbuka.map((id) => (
          <label key={id} className="survey-open">
            <span className="survey-open-q">{t(`survey.q.${id}`)}</span>
            <textarea name={id} rows={3} maxLength={p.teks_maks_aksara} />
            <span className="quiet small">{t("survey.openHint")}</span>
          </label>
        ))}
        {error && (
          <p className="form-error" role="alert">
            {t(error)}
          </p>
        )}
        <button type="submit" className="btn btn-secondary" disabled={busy}>
          {t("survey.send")}
        </button>
      </form>
    </section>
  );
}
