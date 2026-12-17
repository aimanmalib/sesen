import { shortHash } from "../lib/hash";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { parseCkbAddress } from "../lib/ckb-address";
import { formatCkb, type PublicConfig } from "../lib/config";
import { useT } from "../lib/i18n";
import { codeOf } from "../lib/task";
import { backedUp, downloadRecovery, loadPayments, type PaymentList } from "../lib/wallet";
import { loadWorkerNode } from "../node/load";
import type { ChannelBalance } from "../node/types";

const CLOSING = new Set(["ShuttingDown", "Closed"]);

/**
 * The worker's wallet (PRD 3.1 step 4): the balance the node itself reports for its channel with the platform, the
 * payment history with hashes, withdraw (a cooperative channel close to a typed CKB address) and the recovery file.
 * `refresh` changes after every settled task so the figures follow the card.
 */
export function WalletPanel({ config, refresh }: { config: PublicConfig; refresh: number }) {
  const { t, lang } = useT();
  const [bal, setBal] = useState<ChannelBalance | null | undefined>(undefined);
  const [history, setHistory] = useState<PaymentList | null>(null);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [addrError, setAddrError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saved, setSaved] = useState(backedUp);
  const [busy, setBusy] = useState(false);

  const fetchAll = useCallback(async () => {
    const node = await loadWorkerNode();
    return Promise.all([node.balance(config.nod.pubkey), loadPayments()]);
  }, [config.nod.pubkey]);
  const read = useCallback(
    () =>
      fetchAll().then(
        ([b, h]) => {
          setBal(b);
          setHistory(h);
        },
        () => setBal(null),
      ),
    [fetchAll],
  );

  useEffect(() => {
    let live = true;
    fetchAll().then(
      ([b, h]) => {
        if (!live) return;
        setBal(b);
        setHistory(h);
      },
      () => live && setBal(null),
    );
    return () => {
      live = false;
    };
  }, [fetchAll, refresh]);

  const ckb = (shannons: bigint | number) => formatCkb(Number(shannons) / 1e8, lang);
  const closing = bal ? CLOSING.has(bal.state) : false;

  const backup = async () => {
    setNotice(null);
    try {
      await downloadRecovery(config.rangkaian);
      setSaved(true);
      setNotice("backupDone");
    } catch (e) {
      setNotice(codeOf(e) === "no_keys" ? "noKeys" : "failed");
    }
  };

  const withdraw = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const address = String(new FormData(e.currentTarget).get("address") ?? "");
    const parsed = parseCkbAddress(address, config.rangkaian);
    if ("error" in parsed) {
      setAddrError(parsed.error);
      return;
    }
    setAddrError(null);
    setBusy(true);
    try {
      await (await loadWorkerNode()).withdraw(config.nod.pubkey, parsed.script, config.pengeluaran_kadar_yuran);
      setWithdrawOpen(false);
      setNotice("withdrawStarted");
      await read();
    } catch {
      setNotice("failed");
    } finally {
      setBusy(false);
    }
  };

  const count = history?.count ?? 0;

  return (
    <section className="wallet" aria-labelledby="wallet-title">
      <div className="wallet-head">
        <h2 id="wallet-title">{t("wallet.title")}</h2>
        <p className="wallet-balance" aria-live="polite">
          {bal === undefined ? "…" : ckb(bal?.localShannons ?? 0n)}
        </p>
        <p className="quiet small">
          {bal === null
            ? t("wallet.noChannel")
            : closing
              ? t("wallet.closing")
              : t("wallet.balanceNote", { reserve: formatCkb(config.rizab_saluran_ckb, lang) })}
          {bal && bal.pendingShannons > 0n && ` ${t("wallet.pending", { amount: ckb(bal.pendingShannons) })}`}
        </p>
      </div>

      {count > 0 && !saved && (
        <p className="wallet-remind" role="note">
          {t("wallet.remind")}
        </p>
      )}

      <div className="wallet-actions">
        <button type="button" className={count > 0 && !saved ? "btn btn-primary" : "btn btn-secondary"} onClick={() => void backup()}>
          {t("wallet.backup")}
        </button>
        <button type="button" className="btn btn-secondary" aria-expanded={withdrawOpen} disabled={!bal || closing} onClick={() => setWithdrawOpen(!withdrawOpen)}>
          {t("wallet.withdraw")}
        </button>
      </div>
      <p className="quiet small">{t("wallet.backupNote")}</p>

      {withdrawOpen && bal && (
        <form className="wallet-withdraw" onSubmit={(e) => void withdraw(e)}>
          <label className="work-field">
            <span className="work-field-label">{t("wallet.address")}</span>
            <input name="address" required autoComplete="off" autoCapitalize="none" spellCheck={false} inputMode="text" aria-invalid={addrError !== null} />
            <span className="quiet small">{t("wallet.addressHint", { amount: ckb(bal.localShannons) })}</span>
          </label>
          {addrError && (
            <p className="form-error" role="alert">
              {t(`wallet.addressErrors.${addrError}`)}
            </p>
          )}
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {t("wallet.withdrawGo")}
          </button>
        </form>
      )}

      {notice && (
        <p className="wallet-notice" role="status">
          {t(`wallet.notices.${notice}`)}
        </p>
      )}

      <h3 className="wallet-sub">{t("wallet.history", { count })}</h3>
      {history && history.payments.length === 0 && <p className="quiet">{t("wallet.empty")}</p>}
      {history && history.payments.length > 0 && (
        <ol className="wallet-list">
          {history.payments.map((p) => (
            <li key={p.taskId} className="wallet-row">
              <span className="wallet-amount">{ckb(p.amount)}</span>
              <span className="quiet small">{t(`task.kinds.${p.kind}`)}</span>
              <time className="quiet small" dateTime={new Date(p.paidAt).toISOString()}>
                {new Date(p.paidAt).toLocaleString(lang === "ms" ? "ms-MY" : "en-GB", { dateStyle: "medium", timeStyle: "short" })}
              </time>
              <span className="mono small wallet-hash" title={p.paymentHash}>
                {shortHash(p.paymentHash)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
