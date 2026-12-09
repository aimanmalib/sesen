import { useEffect, useRef } from "react";
import { RealTable } from "../components/RealTable";
import { useT } from "../lib/i18n";
import { Link } from "../lib/route";

const ROWS = ["fiber", "chain", "work", "people"] as const;

/** "Real and simulated" (PRD 3.2 Public, 11): the declared split, then the state of the deployed build. */
export function Real() {
  const { t } = useT();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <>
      <section className="wrap live-top">
        <h1 ref={heading} tabIndex={-1} className="page-title">
          {t("realPage.title")}
        </h1>
        <p className="prose lead">{t("realPage.lead")}</p>
        <table className="real real-split">
          <thead>
            <tr>
              <th scope="col">{t("realPage.colReal")}</th>
              <th scope="col">{t("realPage.colSim")}</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((r) => (
              <tr key={r} data-row={r}>
                <td data-label={t("realPage.colReal")}>{t(`realPage.rows.${r}.real`)}</td>
                <td data-label={t("realPage.colSim")} className="quiet">
                  {t(`realPage.rows.${r}.sim`)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="wrap section" aria-labelledby="real-title">
        <h2 id="real-title">{t("real.title")}</h2>
        <p className="prose quiet">{t("real.lead")}</p>
        <RealTable />
        <p className="page-links">
          <Link href="/live">{t("how.live")}</Link>
          <Link href="/how">{t("nav.how")}</Link>
        </p>
      </section>
    </>
  );
}
