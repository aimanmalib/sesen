import { Fragment } from "react";
import { PhoneDemo } from "../components/PhoneDemo";
import { PixelField } from "../components/PixelField";
import { useT } from "../lib/i18n";
import { Link } from "../lib/route";
import realStatus from "../content/real-status.json";

const STEPS = ["lock", "work", "settle"] as const;
const REAL_ROWS = Object.entries(realStatus.rows);

/** Splits the headline into words for the one entrance the page plays; screen readers get the sentence whole. */
function Kinetic({ text }: { text: string }) {
  return (
    <h1 className="hero-title" aria-label={text}>
      {text.split(" ").map((w, i) => (
        <Fragment key={`${i}-${w}`}>
          {i > 0 && " "}
          <span className="kin" style={{ animationDelay: `${i * 70}ms` }} aria-hidden="true">
            {w}
          </span>
        </Fragment>
      ))}
    </h1>
  );
}

export function Home() {
  const { t } = useT();
  return (
    <>
      <section className="hero">
        <PixelField />
        <div className="wrap hero-grid">
          <div className="hero-text">
            <Kinetic text={t("hero.title")} />
            <p className="lead">{t("hero.lead")}</p>
          </div>
          <div className="hero-device">
            <PhoneDemo />
          </div>
          <div className="hero-act">
            <div className="actions">
              <Link href="/work" className="btn btn-primary">
                {t("hero.primary")}
              </Link>
              <a href="#how" className="btn btn-secondary">
                {t("hero.secondary")}
              </a>
            </div>
            <p className="how">{t("hero.how")}</p>
            <p className="small">
              <Link href="/request" className="hero-data">
                {t("hero.data")}
              </Link>
            </p>
            <p className="quiet small mono">{t("hero.network")}</p>
          </div>
        </div>
      </section>

      <section id="how" className="wrap section" aria-labelledby="how-title">
        <h2 id="how-title">{t("steps.title")}</h2>
        <ol className="steps">
          {STEPS.map((s) => (
            <li key={s} className="step">
              <h3>{t(`steps.items.${s}.title`)}</h3>
              <p>{t(`steps.items.${s}.body`)}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="wrap section" aria-labelledby="real-title">
        <h2 id="real-title">{t("real.title")}</h2>
        <p className="prose">{t("real.lead")}</p>
        <table className="real">
          <thead>
            <tr>
              <th scope="col">{t("real.colPart")}</th>
              <th scope="col">{t("real.colState")}</th>
            </tr>
          </thead>
          <tbody>
            {REAL_ROWS.map(([r, on]) => (
              <tr key={r} data-row={r}>
                <td>{t(`real.rows.${r}.part`)}</td>
                <td className={on ? "state-on" : "state-off"}>{t(`real.rows.${r}.state`)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
