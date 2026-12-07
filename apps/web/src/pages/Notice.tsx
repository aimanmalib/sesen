import { useEffect, useRef } from "react";
import { useT } from "../lib/i18n";
import { Link } from "../lib/route";

/** A one-message page (worker app placeholder, not found). Focus lands on the heading when it opens. */
export function Notice({ k }: { k: "work" | "notFound" }) {
  const { t } = useT();
  const h = useRef<HTMLHeadingElement>(null);
  useEffect(() => h.current?.focus(), [k]);
  return (
    <section className="wrap section notice">
      <h1 ref={h} tabIndex={-1}>
        {t(`${k}.title`)}
      </h1>
      <p className="prose">{t(`${k}.body`)}</p>
      <Link href="/" className="btn btn-secondary">
        {t(`${k}.back`)}
      </Link>
    </section>
  );
}
