import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { EligibilityQuiz } from "../components/EligibilityQuiz";
import { More } from "../components/More";
import { PilotConsent } from "../components/PilotConsent";
import { SetupPanel } from "../components/SetupPanel";
import { SurveyPanel } from "../components/SurveyPanel";
import { RestoreLink } from "../components/RestoreLink";
import { TaskPanel } from "../components/TaskPanel";
import { WalletPanel } from "../components/WalletPanel";
import { api, ApiError, clearSession } from "../lib/api";
import { usePublicConfig, type PublicConfig } from "../lib/config";
import { useT } from "../lib/i18n";
import { errorKey, hasSession, initialProgress, runOnboarding, type Progress, type Registration } from "../lib/onboard";
import { rememberBatchLink } from "../lib/batch-link";
import { askRoom, roomKey, type Room } from "../lib/room";
import { useStepTop } from "../lib/step-top";
import { loadWorkerNode, nodeSupported } from "../node/load";

const PSEUDONYM_MAX = 40;
/** Errors that mean the start form must be filled again (nothing was set up yet). */
const FORM_ERRORS = new Set(["invite_required", "invite_invalid", "consent_required", "pubkey_taken", "no_session"]);

/** A pilot link (/work?pilot=CODE, PRD 8.1) fills the invite code and shows the consent screen first. */
function pilotCodeFromUrl(): string {
  try {
    return (new URLSearchParams(window.location.search).get("pilot") ?? "").trim().slice(0, 32);
  } catch {
    return "";
  }
}

function onboardConfig(c: PublicConfig) {
  return {
    ckbRpcUrl: c.ckb_rpc_url,
    nodePubkey: c.nod.pubkey,
    nodeAddress: c.nod.alamat_wss,
    channelShannons: BigInt(Math.round(c.dana_pekerja_ckb * 1e8)),
    pollMs: c.onboarding.semak_ms,
    patienceMs: c.onboarding.sabar_s * 1000,
    nodePatienceMs: (c.onboarding.nod_sabar_s ?? c.onboarding.sabar_s) * 1000,
    direct: c.dana_luar?.aktif === true,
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
  const [skills, setSkills] = useState<string[]>([]);
  const who = useRef<Registration | null>(null);
  const [pilotCode] = useState(pilotCodeFromUrl);
  // A batch link is kept for this tab before setup starts, so the first paid task after setup comes from that batch.
  useState(() => rememberBatchLink(window.location.search));
  const askConsent = pilotCode !== "" || formError === "consent_required";
  const abort = useRef<AbortController | null>(null);
  // Limits are said on this first screen, before the name and the quiz (ADR 0021).
  const [room, setRoom] = useState<Room | null>(null);
  const [checking, setChecking] = useState(false);
  const roomNote = roomKey(room);
  const roomShut = room?.reason === "paused" || room?.reason === "seed_limit_day";

  // Each step opens with its title at the top of the screen: the form, quiz and setup, then the tasks.
  const form = useRef<HTMLFormElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const ready = useRef<HTMLElement>(null);
  const passed = quizPassed ? (progress.steps.ready === "done" ? "ready" : "setup") : "quiz";
  const step = !running ? "form" : quizPassed === null ? null : passed;
  useStepTop(step === "form" ? form : step === "ready" ? ready : grid, step);

  useEffect(() => heading.current?.focus(), []);
  useEffect(() => {
    if (!hasSession()) void askRoom(pilotCode).then(setRoom);
  }, [pilotCode]);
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
    const onUpdate = (p: Progress) => {
      setProgress(p);
      // Nothing was set up yet: back to the form with the reason.
      if (p.error && FORM_ERRORS.has(p.error) && p.steps.node !== "done") {
        setFormError(p.error);
        setRunning(false);
      }
    };
    await runOnboarding(loadWorkerNode, onboardConfig(config), who.current, onUpdate, ctl.signal);
  }, [config]);

  // A returning worker (session saved in this browser) resumes where setup stopped.
  useEffect(() => {
    if (!config || !hasSession()) return;
    api<{ quizPassed: boolean; skills?: string[] }>("GET", "/api/workers/me")
      .then((me) => {
        setQuizPassed(me.quizPassed);
        setSkills(me.skills ?? []);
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

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const next = { pseudonym: String(f.get("pseudonym") ?? "").trim(), inviteCode: String(f.get("invite") ?? "").trim(), consent: f.get("consent") === "on" };
    setFormError(null);
    setChecking(true);
    const r = await askRoom(next.inviteCode);
    setChecking(false);
    setRoom(r);
    if (roomKey(r)) return;
    who.current = next;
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
        <More>
          <p>{t("work.more")}</p>
        </More>
      </header>

      {!running && (
        <form ref={form} className="start-form" onSubmit={(e) => void submit(e)}>
          {roomNote && (
            <p className="form-error" role="alert">
              {t(`work.room.${roomNote}`)}
            </p>
          )}
          <label className="work-field">
            <span className="work-field-label">{t("work.pseudonym")}</span>
            <input name="pseudonym" required maxLength={PSEUDONYM_MAX} autoComplete="nickname" spellCheck={false} />
            <span className="quiet small">{t("work.pseudonymHint")}</span>
          </label>
          {(config?.gerbang_jemputan || pilotCode) && (
            <label className="work-field">
              <span className="work-field-label">{t("work.invite")}</span>
              <input name="invite" required defaultValue={pilotCode} autoComplete="off" autoCapitalize="none" spellCheck={false} />
              <span className="quiet small">{t("work.inviteHint")}</span>
              {!pilotCode && <span className="quiet small">{t("work.judgeHint")}</span>}
            </label>
          )}
          {askConsent && <PilotConsent />}
          {formError && (
            <p className="form-error" role="alert">
              {t(`setup.errors.${errorKey(formError)}`)}
            </p>
          )}
          <button type="submit" className="btn btn-primary" disabled={!config || roomShut || checking}>
            {t("work.start")}
          </button>
          <p className="quiet small">{t("work.keys")}</p>
          {config && <RestoreLink network={config.rangkaian} />}
        </form>
      )}

      {running && config && (
        <div ref={grid} className="work-grid">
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
            <section ref={ready} className="ready" aria-labelledby="ready-title">
              <h2 id="ready-title">{t("ready.title")}</h2>
              {quizPassed ? <TaskPanel config={config} practised={skills} onSettled={() => setSettled((n) => n + 1)} /> : <p>{t("ready.quizFirst")}</p>}
              {quizPassed && <SurveyPanel config={config} refresh={settled} />}
              <WalletPanel config={config} refresh={settled} />
            </section>
          )}
        </div>
      )}
    </div>
  );
}
