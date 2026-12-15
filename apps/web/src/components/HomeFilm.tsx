import measured from "../content/measured.json";
import { useT } from "../lib/i18n";

/** The demo film, served as a static evidence file (ADR 0019); nothing loads until the visitor presses play. */
export function HomeFilm() {
  const { t } = useT();
  return (
    <section id="film" className="wrap section film" aria-labelledby="film-title">
      <div className="film-text">
        <h2 id="film-title">{t("film.title")}</h2>
        <p className="prose">{t("film.lead", { s: measured.filmS.value })}</p>
        <p className="film-links">
          <a href={measured.film} download className="hero-data">
            {t("film.download")}
          </a>
          <a href={measured.evidence} className="hero-data">{t("film.evidence")}</a>
        </p>
      </div>
      <div className="film-frame">
        <video className="film-video" controls preload="none" playsInline poster={measured.poster} aria-label={t("film.label")} width={1920} height={1080}>
          <source src={measured.film} type="video/mp4" />
        </video>
      </div>
    </section>
  );
}
