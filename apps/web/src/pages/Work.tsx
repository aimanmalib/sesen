import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { EligibilityQuiz } from "../components/EligibilityQuiz";
import { SetupPanel } from "../components/SetupPanel";
import { RestoreLink } from "../components/RestoreLink";
import { TaskPanel } from "../components/TaskPanel";
import { WalletPanel } from "../components/WalletPanel";
import { api, ApiError, clearSession } from "../lib/api";
import { usePublicConfig, type PublicConfig } from "../lib/config";
import { useT } from "../lib/i18n";
import { errorKey, hasSession, initialProgress, runOnboarding, type Progress, type Registration } from "../lib/onboard";
import { loadWorkerNode, nodeSupported } from "../node/load";

const PSEUDONYM_MAX = 40;
/** Errors that mean the start form must be filled again (nothing was set up yet). */
const FORM_ERRORS = new Set(["invite_required", "invite_invalid", "pubkey_taken", "no_session"]);

function onboardConfig(c: PublicConfig) {
  return {
    ckbRpcUrl: c.ckb_rpc_url,
    nodePubkey: c.nod.pubkey,
    nodeAddress: c.nod.alamat_wss,
    channelShannons: BigInt(Math.round(c.dana_pekerja_ckb * 1e8)),
    pollMs: c.onboarding.semak_ms,
    patienceMs: c.onboarding.sabar_s * 1000,
  };
}

/** Worker onboarding (PRD 3.1 step 2): a short name, then the wallet setup and the eligibility quiz side by side. */
export function Work() {
  const { t } = useT();
  const config = usePublicConfig();
  const heading = useRef<HTMLHeadingElement>(null);
  const [running, setRunning] = useState(hasSession);
  const [progress, setProgress] = useState<Progress>(initialProgress);
  const [formError, setFormError] = useState<string | null>(null);
  const [quizPassed, setQuizPassed] = useState<boolean | null>(hasSession() ? null : false);
  const [settled, setSettled] = useState(0);
  const who = useRef<Registration | null>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => heading.current?.focus(), []);
  useEffect(() => () => abort.current?.abort(), []);

  const start = useCallback(async () => {
    if (!config) return;
    abort.current?.abort();
    const ctl = new AbortController();
    abort.current = ctl;
    setRunning(true);
    if (!nodeSupported()) {
      setProgress({ ...initialProgress(), error: "node_unsupported" });
      return;
    }
    const node = await loadWorkerNode();
    const onUpdate = (p: Progress) => {
      setProgress(p);
      // Nothing was set up yet: back to the form with the reason.
      if (p.error && FORM_ERRORS.has(p.error) && p.steps.node !== "done") {
        setFormError(p.error);
        setRunning(false);
      }
    };
    await runOnboarding(node, onboardConfig(config), who.current, onUpdate, ctl.signal);
  }, [config]);

  // A returning worker (session saved in this browser) resumes where setup stopped.
  useEffect(() => {
    if (!config || !hasSession()) return;
    api<{ quizPassed: boolean }>("GET", "/api/workers/me")
      .then((me) => {
        setQuizPassed(me.quizPassed);
        void start();
      })
      .catch((e: unknown) => {
        // The server no longer knows this session: start over with the form (the node keys stay on the device).
        if (e instanceof ApiError && e.status === 401) {
          clearSession();
          setQuizPassed(false);
          setRunning(false);
        } else void start();
      });
  }, [config, start]);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    who.current = { pseudonym: String(f.get("pseudonym") ?? "").trim(), inviteCode: String(f.get("invite") ?? "").trim() };
    setFormError(null);
    setQuizPassed(false);
    void start();
  };

  return (
    <div className="wrap section work">
      <header className="work-head">
        <h1 ref={heading} tabIndex={-1}>
          {t("work.title")}
        </h1>
        <p className="prose lead">{t("work.lead")}</p>
      </header>

      {!running && (
        <form className="start-form" onSubmit={submit}>
          <label className="work-field">
            <span className="work-field-label">{t("work.pseudonym")}</span>
            <input name="pseudonym" required maxLength={PSEUDONYM_MAX} autoComplete="nickname" spellCheck={false} />
            <span className="quiet small">{t("work.pseudonymHint")}</span>
          </label>
          {config?.gerbang_jemputan && (
            <label className="work-field">
              <span className="work-field-label">{t("work.invite")}</span>
              <input name="invite" required autoComplete="off" autoCapitalize="none" spellCheck={false} />
              <span className="quiet small">{t("work.inviteHint")}</span>
            </label>
          )}
          {formError && (
            <p className="form-error" role="alert">
              {t(`setup.errors.${errorKey(formError)}`)}
            </p>
          )}
          <button type="submit" className="btn btn-primary" disabled={!config}>
            {t("work.start")}
          </button>
          <p className="quiet small">{t("work.keys")}</p>
          {config && <RestoreLink network={config.rangkaian} />}
        </form>
      )}

      {running && config && (
        <div className="work-grid">
          {/* The quiz comes first so that on one-column phones nothing above it grows while setup runs;
              on desktop the grid places it in column 2 explicitly (ADR 0012). */}
          {quizPassed !== null && (
            <EligibilityQuiz
              alreadyPassed={quizPassed}
              canSend={progress.steps.node === "done"}
              total={config.kuiz.soalan}
              need={config.kuiz.ambang_lulus}
              onPassed={() => setQuizPassed(true)}
            />
          )}
          <SetupPanel progress={progress} config={config} onRetry={() => void start()} />
          {progress.steps.ready === "done" && (
            <section className="ready" aria-labelledby="ready-title">
              <h2 id="ready-title">{t("ready.title")}</h2>
              {quizPassed ? <TaskPanel config={config} onSettled={() => setSettled((n) => n + 1)} /> : <p>{t("ready.quizFirst")}</p>}
              <WalletPanel config={config} refresh={settled} />
            </section>
          )}
        </div>
      )}
    </div>
  );
}
