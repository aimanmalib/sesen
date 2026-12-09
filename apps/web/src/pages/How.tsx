import { useEffect, useRef } from "react";
import { FlowDiagram } from "../components/FlowDiagram";
import { useT } from "../lib/i18n";
import { Link } from "../lib/route";

const TRUST = ["lock", "judge", "custody", "limits"] as const;

/** "How it works" (PRD 3.2 Public): the Fiber flow of one task and the trust model, worded as PRD 5.4. */
export function How() {
  const { t } = useT();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <>
      <section className="wrap live-top">
        <h1 ref={heading} tabIndex={-1} className="page-title">
          {t("how.title")}
        </h1>
        <p className="prose lead">{t("how.lead")}</p>
        <FlowDiagram />
      </section>
      <section className="wrap section" aria-labelledby="trust-title">
        <h2 id="trust-title">{t("how.trustTitle")}</h2>
        <ul className="trust">
          {TRUST.map((k) => (
            <li key={k} className="prose">
              {t(`how.trust.${k}`)}
            </li>
          ))}
        </ul>
        <p className="page-links">
          <Link href="/live">{t("how.live")}</Link>
          <Link href="/real">{t("how.real")}</Link>
        </p>
      </section>
    </>
  );
}
