import { Fragment } from "react";
import { HomeFacts } from "../components/HomeFacts";
import { HomeFaq } from "../components/HomeFaq";
import { HomeFilm } from "../components/HomeFilm";
import { HomeProof } from "../components/HomeProof";
import { HomeRequesters } from "../components/HomeRequesters";
import { PhoneDemo } from "../components/PhoneDemo";
import { PixelField } from "../components/PixelField";
import { RealTable } from "../components/RealTable";
import { useT } from "../lib/i18n";
import { useLive } from "../lib/live";
import { Link } from "../lib/route";

const STEPS = ["lock", "work", "settle"] as const;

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
  // One poll of /api/live feeds both the hero card and the proof section.
  const live = useLive();
  return (
    <>
      <section className="hero">
        <PixelField />
        <div className="wrap hero-grid">
          <div className="hero-text">
            <Kinetic text={t("hero.title")} />
            <p className="lead">{t("hero.lead")}</p>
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
            <p className="small hero-links">
              <Link href="/request" className="hero-data">
                {t("hero.data")}
              </Link>
              <Link href="/live" className="hero-data">
                {t("hero.live")}
              </Link>
            </p>
          </div>
          <div className="hero-device">
            <PhoneDemo live={live} />
          </div>
          <div className="hero-more">
            <p className="how">{t("hero.how")}</p>
            <HomeFacts />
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

      <HomeFilm />

      <HomeProof live={live} />

      <HomeRequesters />

      <HomeFaq />

      <section className="wrap section" aria-labelledby="real-title">
        <h2 id="real-title">{t("real.title")}</h2>
        <p className="prose">{t("real.lead")}</p>
        <RealTable />
        <p className="real-more">
          <Link href="/real">{t("live.real")}</Link>
        </p>
      </section>
    </>
  );
}
