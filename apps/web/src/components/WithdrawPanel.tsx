import { useEffect, useState, type FormEvent } from "react";
import { ApiError } from "../lib/api";
import { formatCkb } from "../lib/config";
import { useT } from "../lib/i18n";
import { rq, toCkb, type Withdrawal } from "../lib/requester";

const NOTICE_OF: Record<string, string> = { bad_invoice: "badInvoice", insufficient_funds: "tooMuch", bad_amount: "tooSmall" };

/**
 * Taking unused money back (PRD 3.4 S3): the requester pastes an invoice from their own Fiber node and the platform
 * node pays it. Only money paid in through a Fiber invoice can go back out; demo credit stays in the workspace.
 * A pending payment is polled until the node reports it sent or failed.
 */
export function WithdrawPanel({ withdrawable, minCkb, pollMs, onChanged }: { withdrawable: number; minCkb: number; pollMs: number; onChanged: () => void }) {
  const { t, lang } = useT();
  const [formOpen, setFormOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [last, setLast] = useState<Withdrawal | null>(null);
  const amount = formatCkb(toCkb(withdrawable), lang);

  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const invoice = String(new FormData(e.currentTarget).get("invoice") ?? "").trim();
    setBusy(true);
    setNotice(null);
    try {
      const r = await rq<{ withdrawal: Withdrawal }>("POST", "/api/requester/withdrawals", { invoice });
      setLast(r.withdrawal);
      setFormOpen(false);
      onChanged();
    } catch (err) {
      setNotice((err instanceof ApiError && NOTICE_OF[err.code]) || "failed");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (last?.status !== "pending") return;
    const id = window.setInterval(() => {
      rq<{ withdrawals: Withdrawal[] }>("GET", "/api/requester/withdrawals")
        .then(({ withdrawals }) => {
          const now = withdrawals.find((w) => w.id === last.id);
          if (!now || now.status === "pending") return;
          setLast(now);
          onChanged();
        })
        .catch(() => undefined);
    }, pollMs);
    return () => window.clearInterval(id);
  }, [last, pollMs, onChanged]);

  return (
    <div className="req-fund req-withdraw">
      <h2 className="req-label">{t("request.withdraw.title")}</h2>
      {last && (
        <p className="req-invoice-state req-withdraw-state" data-status={last.status} aria-live="polite">
          {t(`request.withdraw.status.${last.status}`, { amount: formatCkb(toCkb(last.amount), lang) })}
        </p>
      )}
      <p className="quiet small">{withdrawable > 0 ? t("request.withdraw.available", { amount }) : t("request.withdraw.none")}</p>
      {withdrawable > 0 && (
        <button type="button" className="btn btn-secondary" aria-expanded={formOpen} onClick={() => setFormOpen(!formOpen)}>
          {t("request.withdraw.open")}
        </button>
      )}

      {formOpen && (
        <form className="wallet-withdraw" onSubmit={(e) => void send(e)}>
          <label className="work-field">
            <span className="work-field-label">{t("request.withdraw.invoice")}</span>
            <textarea name="invoice" className="req-text req-invoice-input mono small" required spellCheck={false} autoComplete="off" rows={4} />
            <span className="quiet small">{t("request.withdraw.hint", { amount, min: formatCkb(minCkb, lang) })}</span>
          </label>
          <button type="submit" className="btn btn-secondary" disabled={busy}>
            {t("request.withdraw.send")}
          </button>
        </form>
      )}

      {notice && (
        <p className="wallet-notice" role="status">
          {t(`request.withdraw.notices.${notice}`)}
        </p>
      )}
    </div>
  );
}
