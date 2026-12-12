import { useT } from "../lib/i18n";

/**
 * Says how many of the locked tasks a list shows, when /api/live returned fewer than were ever locked (the wall keeps
 * only the newest dinding.bayaran_maks). Renders nothing while the list is complete.
 */
export function LiveShown({ shown, total }: { shown: number; total: number }) {
  const { t, lang } = useT();
  if (shown >= total) return null;
  const num = (n: number) => new Intl.NumberFormat(lang === "ms" ? "ms-MY" : "en-GB").format(n);
  return <p className="small quiet live-shown">{t("live.shown", { shown: num(shown), total: num(total) })}</p>;
}
