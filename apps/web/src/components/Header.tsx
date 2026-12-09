import { LANGS, useT } from "../lib/i18n";
import { Link } from "../lib/route";
import type { Theme } from "../lib/theme";
import { Mark } from "./Mark";

const LABEL: Record<(typeof LANGS)[number], string> = { en: "EN", ms: "BM" };

export function Header({ theme, onToggleTheme }: { theme: Theme; onToggleTheme: () => void }) {
  const { t, lang, setLang } = useT();
  return (
    <header className="site-header">
      <div className="wrap header-row">
        <Link href="/" className="brand" aria-label={t("nav.home")}>
          <Mark size={30} />
          <span className="brand-word">Sesen</span>
        </Link>
        <nav aria-label={t("nav.main")} className="header-nav">
          <Link href="/live" className="nav-link">
            {t("nav.live")}
          </Link>
          <Link href="/how" className="nav-link">
            {t("nav.how")}
          </Link>
          <div className="lang" role="group" aria-label={t("nav.language")}>
            {LANGS.map((l) => (
              <button key={l} type="button" className="lang-btn" aria-pressed={lang === l} onClick={() => setLang(l)} lang={l}>
                {LABEL[l]}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onToggleTheme}
            aria-label={theme === "dark" ? t("nav.themeToLight") : t("nav.themeToDark")}
          >
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" className="icon">
              {theme === "dark" ? (
                <>
                  <circle cx="12" cy="12" r="4.5" />
                  <path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8" />
                </>
              ) : (
                <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
              )}
            </svg>
          </button>
        </nav>
      </div>
    </header>
  );
}
