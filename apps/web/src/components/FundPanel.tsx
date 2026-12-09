import { useEffect, useState, type FormEvent } from "react";
import { ApiError } from "../lib/api";
import { formatCkb } from "../lib/config";
import { useT } from "../lib/i18n";
import { rq, toCkb, type FundingInvoice, type Limits } from "../lib/requester";

/**
 * Adding money to a workspace (PRD 3.2): (b) testnet demo credit, labelled DEMO and rate limited, and (a) an ordinary
 * Fiber invoice from the platform node, paid from any testnet Fiber node. An open invoice is polled until it is paid.
 */
export function FundPanel({ limits, fiber, pollMs, onFunded }: { limits: Limits; fiber: boolean; pollMs: number; onFunded: () => void }) {
  const { t, lang } = useT();
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [invoice, setInvoice] = useState<FundingInvoice | null>(null);
  const [copied, setCopied] = useState(false);

  const demo = async () => {
    setBusy(true);
    try {
      await rq("POST", "/api/requester/demo-credit");
      setNotice("demoAdded");
      onFunded();
    } catch (e) {
      setNotice(e instanceof ApiError && e.code === "rate_limited" ? "demoLimited" : "failed");
    } finally {
      setBusy(false);
    }
  };

  const issue = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const ckb = Number(new FormData(e.currentTarget).get("ckb"));
    setBusy(true);
    setNotice(null);
    try {
      setInvoice(await rq<FundingInvoice>("POST", "/api/requester/invoices", { ckb }));
      setCopied(false);
      setFormOpen(false);
    } catch (err) {
      setNotice(err instanceof ApiError && err.code === "bad_amount" ? "badAmount" : "failed");
    } finally {
      setBusy(false);
    }
  };

  // While an invoice is open, ask the server (which asks the node) until it is paid or closed.
  useEffect(() => {
    if (invoice?.status !== "open") return;
    const id = window.setInterval(() => {
      rq<{ invoices: FundingInvoice[] }>("GET", "/api/requester/invoices")
        .then(({ invoices }) => {
          const now = invoices.find((i) => i.paymentHash === invoice.paymentHash);
          if (!now || now.status === "open") return;
          setInvoice(now);
          if (now.status === "paid") {
            setNotice("invoicePaid");
            onFunded();
          }
        })
        .catch(() => undefined);
    }, pollMs);
    return () => window.clearInterval(id);
  }, [invoice, pollMs, onFunded]);

  const copy = async () => {
    if (!invoice) return;
    try {
      await navigator.clipboard.writeText(invoice.invoice);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="req-fund">
      <h2 className="req-label">{t("request.fund.title")}</h2>
      <div className="wallet-actions">
        <button type="button" className="btn btn-secondary req-demo" disabled={busy} onClick={() => void demo()}>
          <span className="req-tag">{t("request.fund.demoTag")}</span>
          {t("request.fund.demo", { amount: formatCkb(limits.demoCreditCkb, lang) })}
        </button>
        {fiber && (
          <button type="button" className="btn btn-secondary" aria-expanded={formOpen} onClick={() => setFormOpen(!formOpen)}>
            {t("request.fund.fiber")}
          </button>
        )}
      </div>
      <p className="quiet small">{t("request.fund.demoNote")}</p>

      {formOpen && (
        <form className="wallet-withdraw" onSubmit={(e) => void issue(e)}>
          <label className="work-field">
            <span className="work-field-label">{t("request.fund.amount")}</span>
            <input name="ckb" type="number" inputMode="decimal" required min={limits.invoiceMinCkb} max={limits.invoiceMaxCkb} step="any" />
            <span className="quiet small">
              {t("request.fund.amountHint", { min: formatCkb(limits.invoiceMinCkb, lang), max: formatCkb(limits.invoiceMaxCkb, lang) })}
            </span>
          </label>
          <button type="submit" className="btn btn-secondary" disabled={busy}>
            {t("request.fund.issue")}
          </button>
        </form>
      )}

      {invoice && (
        <div className="req-invoice" data-status={invoice.status}>
          <p className="req-invoice-state" aria-live="polite">
            {t(`request.fund.invoice.${invoice.status}`, { amount: formatCkb(toCkb(invoice.amount), lang) })}
          </p>
          {invoice.status === "open" && (
            <>
              <p className="mono small req-link-text">{invoice.invoice}</p>
              <button type="button" className="btn btn-secondary" onClick={() => void copy()}>
                {copied ? t("request.copied") : t("request.fund.copyInvoice")}
              </button>
              <p className="quiet small">{t("request.fund.payHint")}</p>
            </>
          )}
        </div>
      )}

      {notice && (
        <p className="wallet-notice" role="status">
          {t(`request.fund.notices.${notice}`)}
        </p>
      )}
    </div>
  );
}
