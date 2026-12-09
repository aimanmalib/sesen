import { setGuideMode } from "../lib/guide";
import { useT } from "../lib/i18n";
import { Link } from "../lib/route";
import { Mark } from "./Mark";

export function Footer() {
  const { t } = useT();
  return (
    <footer className="site-footer">
      <div className="wrap footer-row">
        <Mark size={22} />
        <p>{t("footer.event")}</p>
        <p className="quiet">{t("footer.network")}</p>
      </div>
      <nav className="wrap footer-links" aria-label={t("footer.links")}>
        <Link href="/live">{t("footer.live")}</Link>
        <Link href="/how">{t("footer.how")}</Link>
        <Link href="/real">{t("footer.real")}</Link>
        <button
          type="button"
          className="footer-guide"
          onClick={() => {
            setGuideMode("open");
            window.scrollTo(0, 0);
          }}
        >
          {t("footer.guide")}
        </button>
      </nav>
    </footer>
  );
}
