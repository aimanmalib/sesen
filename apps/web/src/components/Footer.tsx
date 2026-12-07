import { useT } from "../lib/i18n";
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
    </footer>
  );
}
