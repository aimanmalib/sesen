import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { BatchBoard } from "../components/BatchBoard";
import { BatchForm } from "../components/BatchForm";
import { FundPanel } from "../components/FundPanel";
import { WithdrawPanel } from "../components/WithdrawPanel";
import { ApiError, api, session } from "../lib/api";
import { formatCkb, usePublicConfig } from "../lib/config";
import { useT } from "../lib/i18n";
import { useStepTop } from "../lib/step-top";
import { forgetRequesterToken, requesterToken, rq, saveRequesterToken, secretLink, toCkb, tokenFromHash, type Workspace } from "../lib/requester";

const NAME_MAX = 60;

/** Opens a secret link: the token moves from the fragment to this browser, and the address bar loses it. */
function adoptLinkToken(): void {
  const token = tokenFromHash(window.location.hash);
  if (!token) return;
  saveRequesterToken(token);
  window.history.replaceState(null, "", "/request");
}

/** Requester workspace (PRD 3.1 step 6): money in, a batch from a template, progress and spend, export. */
export function Request() {
  const { t, lang } = useT();
  const config = usePublicConfig();
  const heading = useRef<HTMLHeadingElement>(null);
  const [token, setToken] = useState(() => {
    adoptLinkToken();
    return requesterToken();
  });
  const [ws, setWs] = useState<Workspace | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  // Kinds this browser's worker passed the practice quiz for; the batch form waits for them so its list does not move under a tap.
  const [practised, setPractised] = useState<string[] | null>(() => (session() ? null : []));

  const page = useRef<HTMLDivElement>(null);
  useStepTop(page, !token ? "form" : ws ? "open" : null);

  useEffect(() => heading.current?.focus(), []);
  useEffect(() => {
    if (practised !== null) return;
    let live = true;
    api<{ skills?: string[] }>("GET", "/api/workers/me")
      .then((me) => live && setPractised(me.skills ?? []))
      .catch(() => live && setPractised([]));
    return () => {
      live = false;
    };
  }, [practised]);

  const apply = useCallback((r: Workspace | ApiError | Error) => {
    if (!(r instanceof Error)) {
      setWs(r);
      setError(null);
    } else if (r instanceof ApiError && r.status === 401) {
      forgetRequesterToken();
      setToken(null);
      setError("unknownLink");
    } else setError("unreachable");
  }, []);
  const fetchWorkspace = () => rq<Workspace>("GET", "/api/requester").catch((e: unknown) => (e instanceof Error ? e : new Error("unknown")));

  useEffect(() => {
    if (!token) return;
    let live = true;
    void fetchWorkspace().then((r) => live && apply(r));
    return () => {
      live = false;
    };
  }, [token, apply]);
  const refresh = useCallback(() => void fetchWorkspace().then(apply), [apply]);
  // Coming back from a worker tab (the batch link) shows the answers that arrived meanwhile.
  useEffect(() => {
    if (!token) return;
    const back = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", back);
    window.addEventListener("focus", back);
    return () => {
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("focus", back);
    };
  }, [token, refresh]);

  const create = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get("name") ?? "").trim();
    setBusy(true);
    try {
      const r = await rq<{ token: string }>("POST", "/api/requesters", { name });
      saveRequesterToken(r.token);
      setToken(r.token);
      setError(null);
    } catch {
      setError("createFailed");
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!token) return;
    try {
      await navigator.clipboard.writeText(secretLink(window.location.origin, token));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const forget = () => {
    forgetRequesterToken();
    setToken(null);
    setWs(null);
  };

  return (
    <div ref={page} className="wrap section req">
      <header className="work-head">
        <h1 ref={heading} tabIndex={-1}>
          {ws ? ws.name : t("request.title")}
        </h1>
        {!ws && <p className="prose lead">{t("request.lead")}</p>}
      </header>

      {error && (
        <p className="form-error" role="alert">
          {t(`request.errors.${error}`)}
        </p>
      )}

      {!token && (
        <form className="start-form" onSubmit={(e) => void create(e)}>
          <label className="work-field">
            <span className="work-field-label">{t("request.name")}</span>
            <input name="name" required maxLength={NAME_MAX} autoComplete="organization" />
            <span className="quiet small">{t("request.nameHint")}</span>
          </label>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {t("request.create")}
          </button>
          <p className="quiet small">{t("request.custody")}</p>
        </form>
      )}

      {token && ws && (
        <div className="req-grid">
          <aside className="req-side" aria-labelledby="req-balance-title">
            <h2 id="req-balance-title" className="req-label">
              {t("request.balance")}
            </h2>
            <p className="req-balance" aria-live="polite">
              {formatCkb(toCkb(ws.balance), lang)}
            </p>
            <p className="quiet small">{t("request.custody")}</p>
            <FundPanel limits={ws.limits} fiber={ws.fiber} pollMs={config?.onboarding.semak_ms ?? 3000} onFunded={refresh} />
            {ws.fiber && (
              <WithdrawPanel withdrawable={ws.withdrawable} minCkb={ws.limits.withdrawMinCkb} pollMs={config?.onboarding.semak_ms ?? 3000} onChanged={refresh} />
            )}
            <div className="req-link">
              <h2 className="req-label">{t("request.link")}</h2>
              <p className="quiet small">{t("request.linkHint")}</p>
              <p className="mono small req-link-text">{secretLink(window.location.origin, token)}</p>
              <div className="wallet-actions">
                <button type="button" className="btn btn-secondary" onClick={() => void copy()}>
                  {copied ? t("request.copied") : t("request.copy")}
                </button>
                <button type="button" className="text-btn" onClick={forget}>
                  {t("request.forget")}
                </button>
              </div>
            </div>
          </aside>
          <div className="req-main">
            <BatchBoard batches={ws.batches} balance={ws.balance} feePercent={ws.limits.feePercent} onChanged={refresh} />
            {practised !== null && <BatchForm ws={ws} practised={practised} onCreated={refresh} />}
          </div>
        </div>
      )}
    </div>
  );
}
