import { AdminPilot } from "../components/AdminPilot";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { formatCkb } from "../lib/config";
import { adminStatus, newInvite, setPause, type AdminStatus } from "../lib/admin";
import { useT } from "../lib/i18n";

const SHANNONS = 100_000_000;

/** Admin screen (PRD 3.2 Admin), behind basic auth on the server: platform state, pause switch, invites, workers. */
export function Admin() {
  const { t, lang } = useT();
  const heading = useRef<HTMLHeadingElement>(null);
  const [s, setS] = useState<AdminStatus | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const apply = useCallback((r: AdminStatus | null) => {
    if (r) setS(r);
    setFailed(!r);
  }, []);
  const load = useCallback(() => adminStatus().catch(() => null).then(apply), [apply]);
  useEffect(() => {
    heading.current?.focus();
    let live = true;
    void adminStatus()
      .catch(() => null)
      .then((r) => live && apply(r));
    return () => {
      live = false;
    };
  }, [apply]);
  const date = (ms: number) => new Intl.DateTimeFormat(lang === "ms" ? "ms-MY" : "en-GB", { dateStyle: "medium", timeStyle: "short" }).format(ms);
  const act = async (f: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await f();
      await load();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  const invite = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const pilot = f.get("pilot") === "on";
    void act(async () => {
      const made = (await newInvite(Number(f.get("uses")), String(f.get("label") ?? ""), pilot)).code;
      setCode(pilot ? `${made}  ${window.location.origin}/work?pilot=${made}` : made);
    });
  };

  return (
    <section className="wrap section admin">
      <h1 ref={heading} tabIndex={-1} className="admin-title">
        {t("admin.title")}
      </h1>
      <p className="quiet">{t("admin.lead")}</p>
      {failed && (
        <p role="alert" className="admin-error">
          {t("admin.error")}{" "}
          <button type="button" className="btn btn-secondary" onClick={() => void load()}>
            {t("admin.retry")}
          </button>
        </p>
      )}
      {!s ? (
        !failed && <p aria-live="polite">{t("admin.loading")}</p>
      ) : (
        <>
          <dl className="admin-facts">
            <div>
              <dt>{t("admin.node")}</dt>
              <dd>
                {s.node.info ? t("admin.nodeUp", { version: s.node.info.version }) : t("admin.nodeDown")}
                {s.node.info && <span className="quiet small">{t("admin.nodeCounts", { peers: s.node.info.peersCount, channels: s.node.info.channelCount })}</span>}
              </dd>
            </div>
            <div>
              <dt>{t("admin.seedWallet")}</dt>
              <dd className="mono">{s.seedWallet.balance !== null ? formatCkb(Number(BigInt(s.seedWallet.balance)) / SHANNONS, lang) : t("admin.seedUnknown")}</dd>
            </div>
            <div>
              <dt>{t("admin.channels")}</dt>
              <dd className="mono">{t("admin.channelsValue", { ready: s.channels.ready, total: s.channels.total })}</dd>
            </div>
            <div>
              <dt>{t("admin.seeds")}</dt>
              <dd className="mono">{t("admin.seedsValue", { n: s.seeds.lastDay, limit: s.seeds.limit })}</dd>
            </div>
          </dl>

          <div className="admin-block" data-paused={s.pause.paused || undefined}>
            <h2>{t("admin.pause.title")}</h2>
            <p aria-live="polite">{s.pause.paused ? t("admin.pause.on") : t("admin.pause.off")}</p>
            {s.pause.config && <p className="small quiet">{t("admin.pause.byConfig")}</p>}
            <button type="button" className={s.pause.switch ? "btn btn-secondary" : "btn btn-primary"} disabled={busy} onClick={() => void act(() => setPause(!s.pause.switch))}>
              {s.pause.switch ? t("admin.pause.resume") : t("admin.pause.stop")}
            </button>
          </div>

          <div className="admin-block">
            <h2>{t("admin.invites.title")}</h2>
            <form className="admin-invite" onSubmit={invite}>
              <label>
                <span className="small">{t("admin.invites.uses")}</span>
                <input name="uses" type="number" min={1} max={1000} defaultValue={10} required />
              </label>
              <label>
                <span className="small">{t("admin.invites.label")}</span>
                <input name="label" type="text" maxLength={60} />
              </label>
              <label className="admin-check">
                <input name="pilot" type="checkbox" />
                <span className="small">{t("admin.invites.pilot")}</span>
              </label>
              <button type="submit" className="btn btn-secondary" disabled={busy}>
                {t("admin.invites.create")}
              </button>
            </form>
            {code && (
              <p className="mono admin-code" aria-live="polite">
                {t("admin.invites.created", { code })}
              </p>
            )}
            {s.invites.length === 0 ? (
              <p className="quiet">{t("admin.invites.none")}</p>
            ) : (
              <ul className="admin-rows">
                {s.invites.map((i) => (
                  <li key={i.code}>
                    <span className="mono">{i.code}</span>
                    <span>{i.label}</span>
                    {i.pilot && <span className="small">{t("admin.invites.pilotTag")}</span>}
                    <span className="quiet small">{t("admin.invites.left", { n: i.usesLeft })}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="admin-block">
            <h2>{t("admin.workers.title")}</h2>
            {s.workers.length === 0 ? (
              <p className="quiet">{t("admin.workers.none")}</p>
            ) : (
              <div className="admin-scroll">
                <table className="real">
                  <thead>
                    <tr>
                      <th scope="col">{t("admin.workers.name")}</th>
                      <th scope="col">{t("admin.workers.joined")}</th>
                      <th scope="col">{t("admin.workers.invite")}</th>
                      <th scope="col">{t("admin.workers.pilot")}</th>
                      <th scope="col">{t("admin.workers.skills")}</th>
                      <th scope="col">{t("admin.workers.paid")}</th>
                      <th scope="col">{t("admin.workers.notPaid")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.workers.map((w) => (
                      <tr key={w.id}>
                        <td>{w.pseudonym}</td>
                        <td>{date(w.createdAt)}</td>
                        <td>{w.invite}</td>
                        <td>{w.pilot ? t(w.survey ? "admin.workers.surveyed" : w.consentAt ? "admin.workers.consented" : "admin.workers.pilotNoConsent") : ""}</td>
                        <td className="mono">{w.skills ?? ""}</td>
                        <td className="mono">{w.paid}</td>
                        <td className="mono">{w.notPaid}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <AdminPilot pilot={s.pilot} />

          <div className="admin-block">
            <h2>{t("admin.config.title")}</h2>
            <p className="small quiet">{t("admin.config.lead")}</p>
            <pre className="admin-config mono small">{JSON.stringify(s.config, null, 2)}</pre>
          </div>
        </>
      )}
    </section>
  );
}
