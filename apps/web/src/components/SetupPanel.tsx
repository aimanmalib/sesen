import { shortHash } from "../lib/hash";
import { useT } from "../lib/i18n";
import { formatCkb, type PublicConfig } from "../lib/config";
import { errorKey, STEP_IDS, type Progress, type StepId } from "../lib/onboard";
import { More } from "./More";
import { SetupClock } from "./SetupClock";
import { useSetupRetry } from "../lib/use-setup-retry";

/**
 * "Your wallet, on this device": the four real onboarding steps as a column of sen cells (the hero's motif).
 * A cell is outlined while waiting, pulses while working and fills when the chain confirms it.
 */
export function SetupPanel({ progress, config, onRetry }: { progress: Progress; config: PublicConfig; onRetry: () => void }) {
  const { t, lang } = useT();
  const watch = useSetupRetry(progress, config.onboarding, onRetry);
  const txFor: Partial<Record<StepId, string | null>> = { seed: progress.seedTx, channel: progress.fundingTx };
  const vars = {
    seed: formatCkb(config.benih_ckb, lang),
    channel: formatCkb(config.dana_pekerja_ckb, lang),
    reserve: formatCkb(config.rizab_saluran_ckb, lang),
  };
  return (
    <section className="setup" aria-labelledby="setup-title">
      <h2 id="setup-title">{t("setup.title")}</h2>
      <SetupClock progress={progress} typical={config.onboarding.langkah_s} watch={watch} />
      <ol className="setup-steps">
        {STEP_IDS.map((id) => {
          const state = progress.steps[id];
          const tx = txFor[id];
          // Direct funding: one transaction is both the starting balance and the channel, so both steps say so.
          const key = progress.mode === "direct" && (id === "seed" || id === "channel") ? `setup.direct.${id}` : `setup.steps.${id}`;
          return (
            <li key={id} className="setup-step" data-step={id} data-state={state}>
              <span className="sen-cell" aria-hidden="true" />
              <div className="setup-text">
                <h3>{t(`${key}.title`)}</h3>
                <p className="quiet small">{t(`${key}.body`, vars)}</p>
                <p className="setup-state small" aria-live="polite">
                  <span className="visually-hidden">{t(`${key}.title`)}: </span>
                  {t(`setup.state.${state}`)}
                </p>
                {tx && (
                  <a className="tx-link mono small" href={config.penjelajah_tx_url.replace("{tx}", tx)} target="_blank" rel="noreferrer">
                    <span className="visually-hidden">{t("setup.tx")} </span>
                    {shortHash(tx)}
                  </a>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {progress.error && watch.retryIn === null ? (
        <div className="setup-error" role="alert">
          <p>{t(`setup.errors.${errorKey(progress.error)}`)}</p>
          {progress.detail && <p className="quiet small">{t("setup.detail", { detail: progress.detail })}</p>}
          {watch.attempt > 0 && <p className="quiet small">{t("setup.auto.spent", { n: watch.attempt, max: watch.max })}</p>}
          <button type="button" className="btn btn-secondary" onClick={watch.retryByHand}>
            {t("setup.retry")}
          </button>
        </div>
      ) : (
        progress.steps.ready !== "done" && <p className="quiet small">{t("setup.keepOpen")}</p>
      )}
      <More>
        <p>{t("setup.more.blocks")}</p>
        <p>{t("setup.more.reserve", vars)}</p>
      </More>
    </section>
  );
}
