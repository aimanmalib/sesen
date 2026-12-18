import { useEffect, useRef } from "react";
import { EmptyState } from "../components/EmptyState";
import { LiveField } from "../components/LiveField";
import { LiveShown } from "../components/LiveShown";
import { PreimageCheck } from "../components/PreimageCheck";
import { ShowMore, useRows } from "../components/ShowMore";
import { RealTable } from "../components/RealTable";
import { formatCkb, usePublicConfig } from "../lib/config";
import { shortHash, txUrl } from "../lib/hash";
import { useT } from "../lib/i18n";
import { useLive } from "../lib/live";
import { Link } from "../lib/route";

const SHANNONS = 100_000_000;

/** Proof wall (PRD 3.1 step 5): the newest locked payments (totals count all), the funding transactions, totals, and what is real. */
export function Live() {
  const { t, lang } = useT();
  const config = usePublicConfig();
  const { view, at, offline, fresh } = useLive();
  const payments = useRows(view?.payments ?? [], view?.rowsStep ?? 1);
  const channels = useRows(view?.channels ?? [], view?.rowsStep ?? 1);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const time = (ms: number) => new Intl.DateTimeFormat(lang === "ms" ? "ms-MY" : "en-GB", { dateStyle: "medium", timeStyle: "medium" }).format(ms);
  const ckb = (shannons: number) => formatCkb(shannons / SHANNONS, lang);
  const num = (n: number) => new Intl.NumberFormat(lang === "ms" ? "ms-MY" : "en-GB").format(n);

  return (
    <>
      <section className="wrap live-top" aria-busy={!view && !offline}>
        <h1 ref={heading} tabIndex={-1} className="page-title">
          {t("live.title")}
        </h1>
        <p className="prose lead">{t("live.lead")}</p>
        <p className="small quiet live-status" aria-live="polite">
          {offline ? (view ? t("live.offline") : "") : at ? t("live.updated", { time: time(at) }) : t("live.loading")}
        </p>
        {offline && !view && (
          <EmptyState kind="error">
            <p>{t("live.offlineNone")}</p>
            <div className="empty-actions">
              <button type="button" className="btn btn-secondary" onClick={() => window.location.reload()}>
                {t("live.reload")}
              </button>
              <a href="/evidence/proofs.html" className="btn btn-secondary">
                {t("live.proofsLink")}
              </a>
            </div>
          </EmptyState>
        )}
        {view && (
          <dl className="live-totals">
            <div>
              <dt>{t("live.totals.paid")}</dt>
              <dd className="mono">{num(view.totals.paid)}</dd>
            </div>
            <div>
              <dt>{t("live.totals.amount")}</dt>
              <dd className="mono">{ckb(view.totals.paidAmount)}</dd>
            </div>
            <div>
              <dt>{t("live.totals.notPaid")}</dt>
              <dd className="mono">{num(view.totals.notPaid)}</dd>
            </div>
            <div>
              <dt>{t("live.totals.channels")}</dt>
              <dd className="mono">{num(view.totals.channels)}</dd>
            </div>
          </dl>
        )}
        {view && view.payments.length > 0 && <LiveField payments={view.payments} fresh={fresh} label={t("live.fieldLabel")} />}
      </section>

      {view && (
        <section className="wrap section live-list" aria-labelledby="pay-title">
          <h2 id="pay-title">{t("live.paymentsTitle")}</h2>
          <LiveShown shown={payments.rows.length} total={view.totals.locks} />
          {view.totals.automatedPaid > 0 && <p className="small quiet prose">{t("live.automated", { n: num(view.totals.automatedPaid) })}</p>}
          {view.payments.some((p) => p.preimage) && <p className="small quiet prose">{t("live.checkLead")}</p>}
          {view.payments.length === 0 ? (
            <EmptyState>
              <p>{t("live.empty")}</p>
              <Link href="/work" className="btn btn-primary">
                {t("live.emptyAction")}
              </Link>
            </EmptyState>
          ) : (
            <table className="pay-table">
              <thead>
                <tr>
                  <th scope="col">{t("live.col.result")}</th>
                  <th scope="col">{t("live.col.amount")}</th>
                  <th scope="col">{t("live.col.kind")}</th>
                  <th scope="col">{t("live.col.hash")}</th>
                  <th scope="col">{t("live.col.locked")}</th>
                  <th scope="col">{t("live.col.settle")}</th>
                  <th scope="col">{t("live.col.preimage")}</th>
                </tr>
              </thead>
              <tbody>
                {payments.rows.map((p) => (
                  <tr key={p.paymentHash} data-result={p.result}>
                    <td data-label={t("live.col.result")}>
                      <span>
                        <span className="pay-result">{t(`live.result.${p.result}`)}</span>
                        {p.automated && <span className="pay-tag mono">{t("live.scripted")}</span>}
                      </span>
                    </td>
                    <td data-label={t("live.col.amount")} className="mono">
                      {ckb(p.amount)}
                    </td>
                    <td data-label={t("live.col.kind")}>{t(`task.kinds.${p.kind}`)}</td>
                    <td data-label={t("live.col.hash")} className="mono" title={p.paymentHash}>
                      {shortHash(p.paymentHash, 8)}
                    </td>
                    <td data-label={t("live.col.locked")}>{time(p.lockedAt)}</td>
                    <td data-label={t("live.col.settle")} className="mono">
                      {p.settleMs !== null ? t("live.ms", { ms: num(p.settleMs) }) : ""}
                    </td>
                    <td data-label={t("live.col.preimage")}>{p.preimage && <PreimageCheck preimage={p.preimage} paymentHash={p.paymentHash} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <ShowMore more={payments.more} label={t("live.morePayments")} />
        </section>
      )}

      {view && (
        <section className="wrap section live-chain" aria-labelledby="chain-title">
          <h2 id="chain-title">{t("live.channelsTitle")}</h2>
          <p className="prose quiet">{view.channels.length ? t("live.channelsLead") : t("live.channelsNone")}</p>
          {config && view.channels.length > 0 && (
            <ul className="chain-list">
              {channels.rows.map((c) => (
                <li key={c.fundingTxHash}>
                  <a className="mono tx-link" href={txUrl(config.penjelajah_tx_url, c.fundingTxHash)} target="_blank" rel="noreferrer" title={c.fundingTxHash}>
                    {shortHash(c.fundingTxHash, 8)}
                  </a>
                  <span className="small quiet">{t("live.openedAt", { time: time(c.openedAt) })}</span>
                  {c.automated && <span className="pay-tag mono">{t("live.scripted")}</span>}
                </li>
              ))}
            </ul>
          )}
          <ShowMore more={channels.more} label={t("live.moreChannels")} />
        </section>
      )}

      <section className="wrap section" aria-labelledby="real-title">
        <h2 id="real-title">{t("real.title")}</h2>
        <p className="prose quiet">{t("real.lead")}</p>
        <RealTable />
        <p className="page-links">
          <Link href="/how">{t("live.how")}</Link>
          <Link href="/real">{t("live.real")}</Link>
        </p>
      </section>
    </>
  );
}
