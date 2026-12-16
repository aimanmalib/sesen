import { useT } from "../lib/i18n";
import { errorKey, type Progress } from "../lib/onboard";
import { duration, estimate, type StepSeconds } from "../lib/setup-time";
import type { SetupWatch } from "../lib/use-setup-retry";

/**
 * The line under the setup title (ADR 0023): which step runs and about how long is left, from measured step times in
 * config; past a step's typical time it says so; when Sesen is about to start setup again it shows the count and a
 * button to do it now. Nothing shows once setup is ready.
 */
export function SetupClock({ progress, typical, watch }: { progress: Progress; typical: StepSeconds | undefined; watch: SetupWatch }) {
  const { t } = useT();
  if (progress.steps.ready === "done") return null;
  const raw = typical ? estimate(progress, watch.now, typical) : null;
  // A step past the stall limit is late whatever its typical time says.
  const est = raw && watch.reason === "stalled" ? { ...raw, left: null } : raw;
  return (
    <div className="setup-clock">
      {est && (
        <p className="setup-eta" data-late={est.left === null}>
          <span>{t("setup.eta.step", { n: est.step, of: est.of })}</span>{" "}
          <span className="setup-eta-time">
            {est.left === null ? t("setup.eta.late", { s: duration(est.elapsed, t) }) : t("setup.eta.left", { s: duration(est.left, t) })}
          </span>
        </p>
      )}
      {watch.retryIn !== null && (
        <div className="setup-auto">
          <p role="status">
            {watch.reason === "stalled" ? t("setup.auto.stalled") : t(`setup.errors.${errorKey(progress.error ?? "unknown")}`)}{" "}
            {t("setup.auto.count", { n: watch.attempt + 1, max: watch.max })}{" "}
            <span aria-hidden="true" className="setup-eta-time">
              {t("setup.auto.in", { s: duration(watch.retryIn, t) })}
            </span>
          </p>
          <button type="button" className="btn btn-secondary" onClick={watch.retryNow}>
            {t("setup.auto.now")}
          </button>
        </div>
      )}
    </div>
  );
}
