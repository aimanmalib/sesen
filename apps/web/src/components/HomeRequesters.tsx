import measured from "../content/measured.json";
import { usePublicConfig } from "../lib/config";
import { useT } from "../lib/i18n";
import { exampleBatch, formatRinggit } from "../lib/pricing";
import { Link } from "../lib/route";

/** «For requesters»: what Sesen gives a data team, and one batch priced at the mainnet working price from config. */
export function HomeRequesters() {
  const { t, lang } = useT();
  const config = usePublicConfig();
  const num = (n: number) => new Intl.NumberFormat(lang === "ms" ? "ms-MY" : "en-GB").format(n);
  const b = config ? exampleBatch({ ...config.harga_kerja, pertimbangan_setiap_tugasan: config.pertimbangan_setiap_tugasan, yuran_platform_peratus: config.yuran_platform_peratus }) : null;
  const rm = (sen: number) => formatRinggit(sen, lang);

  return (
    <section id="requesters" className="wrap section buy" aria-labelledby="buy-title">
      <div className="buy-text">
        <h2 id="buy-title">{t("buy.title")}</h2>
        <p className="prose">{t("buy.lead")}</p>
        <div className="buy-actions">
          <Link href="/request" className="btn btn-secondary">
            {t("buy.try")}
          </Link>
          <a href={measured.market} className="hero-data">
            {t("buy.market")}
          </a>
        </div>
      </div>
      <div className="price" aria-busy={!b}>
        <h3>{t("buy.priceTitle")}</h3>
        {b && (
          <>
            <table className="price-sum">
              <tbody>
                <tr>
                  <th scope="row" colSpan={2}>
                    {t("buy.items", { items: num(b.items), judgments: num(b.judgments) })}
                  </th>
                </tr>
                <tr>
                  <th scope="row">{t("buy.tasks", { perTask: num(b.perTask) })}</th>
                  <td>{t("buy.tasksValue", { tasks: num(b.tasks) })}</td>
                </tr>
                <tr>
                  <th scope="row">{t("buy.workers", { sen: num(b.senPerTask) })}</th>
                  <td>{rm(b.workersSen)}</td>
                </tr>
                <tr>
                  <th scope="row">{t("buy.fee", { fee: num(b.feePercent) })}</th>
                  <td>{rm(b.feeSen)}</td>
                </tr>
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">{t("buy.total")}</th>
                  <td className="price-total">{rm(b.totalSen)}</td>
                </tr>
              </tfoot>
            </table>
            <p className="small quiet">
              {t("buy.priceBatchMax", { items: num(b.itemsPerTask), perTask: num(b.perTask), max: num(config?.kelompok_butir_maks ?? 0) })}
            </p>
            <p className="small quiet">{t("buy.assumption")}</p>
          </>
        )}
      </div>
    </section>
  );
}
