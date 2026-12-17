import { useState } from "react";
import { useGuideMode } from "../lib/guide";
import { useT } from "../lib/i18n";
import { Link } from "../lib/route";

/** The steps of the judge path (PRD 3.1, M4), each with the page it happens on: four as a worker, one as a requester. */
const STEPS = [
  { id: "work", href: "/work" },
  { id: "task", href: "/work" },
  { id: "wallet", href: "/work" },
  { id: "live", href: "/live" },
  { id: "request", href: "/request" },
] as const;

/**
 * Judge guide: a band under the header, in the page flow (no overlay), so it never covers the controls it points to.
 * There by itself on the first visit as one row with a button to step 1, so the hero's headline, buttons and product
 * card stay on the first screen (ADR 0013, 0024). The title opens the list of steps; picking one folds the band to a
 * row naming the step. On phones the list shows step titles and only the text of the step whose page is open.
 */
export function Guide({ path }: { path: string }) {
  const { t } = useT();
  const [mode, setMode] = useGuideMode();
  const [listed, setListed] = useState(false);
  if (mode === "hidden" || path.startsWith("/admin")) return null;
  const index = STEPS.findIndex((s) => s.href === path);
  const here = index >= 0 ? STEPS[index]?.id : undefined;
  const compact = mode === "open" && !listed;
  const full = mode === "open" && !compact;
  const toggle = () => {
    if (full) return setMode("row");
    setListed(true);
    setMode("open");
  };
  const hide = (
    <button type="button" className="guide-close" onClick={() => setMode("hidden")} aria-label={t("guide.hide")}>
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" className="icon">
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    </button>
  );
  return (
    <aside className="guide" aria-labelledby="guide-title" data-full={full || undefined} data-compact={compact || undefined}>
      <div className="wrap">
        <div className="guide-bar">
          <span className="guide-cell" aria-hidden="true" />
          <h2 id="guide-title" className="guide-title">
            <button type="button" className="guide-toggle" aria-expanded={full} onClick={toggle}>
              {t("guide.title")}
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" className="icon guide-chevron">
                <path d="M6 9l6 6 6-6" />
              </svg>
            </button>
          </h2>
          <p className="small guide-where">
            {index >= 0 ? t("guide.step", { n: index + 1, total: STEPS.length }) : !full && <span className="guide-short">{t("guide.short")}</span>}
          </p>
          {compact && index < 0 && (
            <Link href={STEPS[0].href} className="guide-start" onClick={() => setMode("row")}>
              {t("guide.start")}
            </Link>
          )}
          {hide}
        </div>
        {full && (
          <div className="guide-body">
            <p className="small quiet guide-lead">{t("guide.lead")}</p>
            <ol className="guide-steps">
              {STEPS.map((s) => (
                <li key={s.id} className="guide-step" data-here={here === s.id || undefined}>
                  <span className="guide-dot" aria-hidden="true" />
                  <div>
                    <Link href={s.href} className="guide-link" aria-current={here === s.id ? "step" : undefined} onClick={() => setMode("row")}>
                      {t(`guide.steps.${s.id}.title`)}
                    </Link>
                    {here === s.id && <span className="guide-here small">{t("guide.here")}</span>}
                    <p className="small quiet">{t(`guide.steps.${s.id}.body`)}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </aside>
  );
}
