import { EmptyState } from "./EmptyState";
import { LiveField } from "./LiveField";
import { LiveShown } from "./LiveShown";
import { formatCkb } from "../lib/config";
import { shortHash } from "../lib/hash";
import { useT } from "../lib/i18n";
import type { LiveState } from "../lib/live";
import { Link } from "../lib/route";

const SHANNONS = 100_000_000;

/**
 * The landing page's proof: the proof wall's field of real payments (one cell per locked task), the latest paid task
 * with its hash and settle time, and how many paid tasks were scripted. Reads the same /api/live the wall reads.
 */
export function HomeProof({ live }: { live: LiveState }) {
  const { t, lang } = useT();
  const { view, offline } = live;
  const num = (n: number) => new Intl.NumberFormat(lang === "ms" ? "ms-MY" : "en-GB").format(n);
  const latest = view?.payments.find((p) => p.result === "paid");

  return (
    <section id="proof" className="wrap section proof" aria-labelledby="proof-title" aria-busy={!view && !offline}>
      <div className="proof-text">
        <h2 id="proof-title">{t("proof.title")}</h2>
        <p className="prose">{t("proof.lead")}</p>
        {latest && (
          <p className="proof-latest">
            <span className="quiet">{t("proof.latest")}</span>{" "}
            <span className="mono proof-data">
              <span>{formatCkb(latest.amount / SHANNONS, lang)}</span>
              <span title={latest.paymentHash}>{shortHash(latest.paymentHash, 8)}</span>
              {latest.settleMs !== null && <span>{t("live.ms", { ms: num(latest.settleMs) })}</span>}
            </span>
          </p>
        )}
        {view && <LiveShown shown={view.payments.length} total={view.totals.locks} />}
        {view && view.totals.automatedPaid > 0 && (
          <p className="small quiet">{t("proof.scripted", { n: num(view.totals.automatedPaid), total: num(view.totals.paid) })}</p>
        )}
        <p className="small quiet" aria-live="polite">
          {offline ? (view ? t("live.offline") : "") : !view ? t("live.loading") : ""}
        </p>
        <Link href="/live" className="btn btn-secondary">
          {t("proof.action")}
        </Link>
      </div>
      <div className="proof-field">
        {view && view.payments.length > 0 ? (
          <LiveField payments={view.payments} fresh={new Set()} label={t("live.fieldLabel")} />
        ) : (
          (view || offline) && (
            <EmptyState kind={view ? "empty" : "error"}>
              <p>{t(view ? "live.empty" : "live.offlineNone")}</p>
            </EmptyState>
          )
        )}
      </div>
    </section>
  );
}
